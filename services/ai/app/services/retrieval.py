"""Embedding, authorized retrieval, and post-filter enforcement."""

import math

from app.clients.protocols import EmbeddingClient
from app.repositories.chunk_repository import ChunkRepository
from app.schemas.grounding import AuthorizedDocument, AuthorizedScope, RetrievedEvidence
from app.services.reranking import LangChainEvidenceReranker

SUMMARY_BATCH_CHUNKS = 50


class RetrievalService:
    """Retrieve evidence and reject repository results outside Java's scope."""

    def __init__(
        self,
        *,
        embedding_client: EmbeddingClient,
        chunk_repository: ChunkRepository,
        embedding_dimensions: int = 1024,
        minimum_relevance: float = 0.3,
        candidate_limit: int = 32,
        reranker: LangChainEvidenceReranker | None = None,
    ) -> None:
        """Create an authorized retrieval service.

        Args:
            embedding_client: Provider used to embed the query.
            chunk_repository: Repository that applies scope before ranking.
            embedding_dimensions: Exact vector length required by the index.
            minimum_relevance: Inclusive relevance threshold in the range 0..1.
            candidate_limit: Number of hybrid candidates fetched before reranking, 8..100.
            reranker: Optional LangChain reranker; a deterministic instance is used by default.

        Returns:
            None.

        Raises:
            ValueError: If dimensions or relevance threshold are invalid.
        """

        if embedding_dimensions < 1:
            raise ValueError("embedding_dimensions must be positive")
        if not 0.0 <= minimum_relevance <= 1.0:
            raise ValueError("minimum_relevance must be between zero and one")
        if not 8 <= candidate_limit <= 100:
            raise ValueError("candidate_limit must be between 8 and 100")
        self._embedding_client = embedding_client
        self._chunk_repository = chunk_repository
        self._embedding_dimensions = embedding_dimensions
        self._minimum_relevance = minimum_relevance
        self._candidate_limit = candidate_limit
        self._reranker = reranker or LangChainEvidenceReranker()

    async def retrieve(
        self,
        *,
        query: str,
        scope: AuthorizedScope,
        limit: int = 8,
    ) -> tuple[RetrievedEvidence, ...]:
        """Embed a query and return only sufficiently relevant authorized evidence.

        Args:
            query: Non-blank question, summary instruction, or quiz topic.
            scope: Minimal immutable scope supplied by Java.
            limit: Maximum chunks requested from the repository, from 1 to 50.

        Returns:
            Post-filtered evidence in repository ranking order.

        Raises:
            ValueError: If input, vector dimensions, or repository output is invalid.
            RuntimeError: If the embedding provider fails.
        """

        normalized_query = query.strip()
        if not normalized_query:
            raise ValueError("query must not be blank")
        if not 1 <= limit <= 50:
            raise ValueError("limit must be between 1 and 50")

        vectors = await self._embedding_client.embed((normalized_query,))
        if len(vectors) != 1 or len(vectors[0]) != self._embedding_dimensions:
            raise ValueError("embedding provider returned unexpected dimensions")
        if any(not math.isfinite(value) for value in vectors[0]) or not any(vectors[0]):
            raise ValueError("embedding must contain finite values and have nonzero magnitude")
        candidates = self._chunk_repository.search(
            query_text=normalized_query,
            query_embedding=vectors[0],
            scope=scope,
            limit=max(limit, self._candidate_limit),
        )
        authorized_candidates = tuple(
            evidence
            for evidence in candidates
            if evidence.relevance_score >= self._minimum_relevance
            and _is_authorized(evidence, scope.documents)
        )
        return await self._reranker.rerank(
            query=normalized_query,
            evidence=authorized_candidates,
            scope=scope,
            limit=limit,
        )

    def summary_page_heads(self, *, scope: AuthorizedScope) -> tuple[RetrievedEvidence, ...]:
        """Preview permitted page headings without embedding or top-k search.

        Args: scope: Java-authorized document/page subset.
        Returns: At most 5000 authorized page previews for chapter detection.
        Raises: ValueError when the preview scope is too large.
        """
        previews = self._chunk_repository.summary_page_heads(scope=scope, limit=5001)
        if len(previews) > 5000:
            raise ValueError("summary chapter scope exceeds page preview budget")
        return tuple(item for item in previews if _is_authorized(item, scope.documents))

    def collect_for_summary(self, *, scope: AuthorizedScope) -> tuple[RetrievedEvidence, ...]:
        """Count and read the complete summary scope in a single ordered SELECT.

        Args:
            scope: Java-approved documents, versions and pages.

        Returns:
            All authorized chunks in stable page order, or empty if a selected
            document has no usable indexed evidence. No vector search or Top K.

        Raises:
            ValueError: Changed scope or unauthorized/duplicate rows.
            SQLAlchemyError: Database failure; never returns a partial summary.
        """
        count = self._chunk_repository.count_for_summary(scope=scope)
        # A single ordered read avoids mixing active index generations across
        # multiple OFFSET queries at READ COMMITTED. One extra row detects growth.
        chunks = self._chunk_repository.collect(scope=scope, limit=count + 1)
        if len(chunks) != count or self._chunk_repository.count_for_summary(scope=scope) != count:
            raise ValueError("summary index changed while collecting chunks; retry request")
        seen: set[str] = set()
        for item in chunks:
            if not _is_authorized(item, scope.documents) or item.evidence_id in seen:
                raise ValueError("summary collection returned invalid or duplicate evidence")
            seen.add(item.evidence_id)
        if {item.document_id for item in chunks} != {
            document.document_id for document in scope.documents
        }:
            return ()
        return chunks


def _is_authorized(
    evidence: RetrievedEvidence,
    documents: tuple[AuthorizedDocument, ...],
) -> bool:
    """Check one retrieved chunk against the immutable document allow-list.

    Args:
        evidence: Repository result to validate again after retrieval.
        documents: Document scopes granted by Java.

    Returns:
        True only when document, version, owner, type, and page all match.

    Raises:
        None.
    """

    for document in documents:
        if evidence.document_id != document.document_id:
            continue
        if evidence.document_version != document.document_version:
            continue
        if evidence.source_type is not document.source_type:
            continue
        if document.owner_id is not None and evidence.owner_id != document.owner_id:
            continue
        page_is_disallowed = (
            document.allowed_pages is not None
            and evidence.page_number not in document.allowed_pages
        )
        if page_is_disallowed:
            continue
        return True
    return False
