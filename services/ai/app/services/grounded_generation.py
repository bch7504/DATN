"""Grounded answer, summary, and quiz generation services."""

import re

from app.clients.protocols import AnswerGenerationClient, QuizGenerationClient
from app.repositories.models import SourceType
from app.schemas.grounding import (
    AnswerStatus,
    AuthorizedScope,
    Citation,
    GroundedAnswerResult,
    NormalizedBoundingBox,
    QuizDraft,
    QuizGenerationArgs,
    QuizImageReference,
    QuizQuestionDraft,
    RetrievedEvidence,
    SummaryPart,
)
from app.schemas.orchestration import ConversationTurn, SummaryTarget
from app.services.retrieval import SUMMARY_BATCH_CHUNKS, RetrievalService
from app.services.summary_scope import resolve_summary_scope

SUMMARY_MERGE_FAN_IN = 8


class InvalidGenerationOutput(RuntimeError):
    """Provider output violated grounding/count rules after schema validation."""


class GroundedAnswerService:
    """Answer or summarize only when authorized evidence is available."""

    def __init__(
        self,
        *,
        retrieval_service: RetrievalService,
        generation_client: AnswerGenerationClient,
    ) -> None:
        """Create a grounded answer service.

        Args:
            retrieval_service: Authorized evidence retrieval service.
            generation_client: Structured answer-generation provider.

        Returns:
            None.

        Raises:
            None.
        """

        self._retrieval_service = retrieval_service
        self._generation_client = generation_client

    async def answer(
        self,
        *,
        instruction: str,
        scope: AuthorizedScope,
        retrieval_limit: int = 8,
        history: tuple[ConversationTurn, ...] = (),
    ) -> GroundedAnswerResult:
        """Produce one answer or deterministic NO_EVIDENCE.

        Args:
            instruction: Student question or requested summary focus.
            scope: Documents and pages authorized by Java. Course Tutor expands
                from the current slide page to the slide, then to linked support.
            retrieval_limit: Maximum number of chunks used as evidence.
            history: At most twelve prior turns used only to resolve follow-up references.

        Returns:
            ANSWERED with validated citations, or NO_EVIDENCE without text.

        Raises:
            ValueError: If input is invalid.
            InvalidGenerationOutput: If provider cites unknown evidence.
            RuntimeError: If embedding, retrieval, or generation fails.
        """

        if len(history) > 12:
            raise ValueError("history must contain at most twelve turns")
        working_query = instruction.strip()
        if history:
            if scope.current_page_number is None:
                raise ValueError("conversation history requires current page context")
            working_query = await self._generation_client.contextualize_query(
                question=working_query,
                history=history,
                current_page_number=scope.current_page_number,
            )
        for stage_scope in _answer_scopes(scope):
            evidence = await self._retrieval_service.retrieve(
                query=working_query,
                scope=stage_scope,
                limit=retrieval_limit,
            )
            if not evidence:
                continue
            generated = await self._generation_client.generate_answer(
                instruction=working_query,
                evidence=evidence,
            )
            if generated.answer is None:
                continue
            citations = _citations_from_ids(generated.cited_evidence_ids, evidence)
            return GroundedAnswerResult(
                status=AnswerStatus.ANSWERED,
                answer=generated.answer.strip(),
                citations=citations,
            )
        return GroundedAnswerResult(status=AnswerStatus.NO_EVIDENCE)

    def resolve_summary_target(
        self, *, target: SummaryTarget, scope: AuthorizedScope
    ) -> AuthorizedScope | None:
        """Resolve the requested chapter/PDF/page subset before loading summary chunks.

        Args: target: structured user intent; scope: immutable Java authorization.
        Returns: Narrowed authorized scope or None when clarification is necessary.
        Raises: database errors if authorized previews cannot be loaded.
        """
        return resolve_summary_scope(
            target=target,
            scope=scope,
            page_heads=self._retrieval_service.summary_page_heads,
        )

    async def summarize(self, *, instruction: str, scope: AuthorizedScope) -> GroundedAnswerResult:
        """Summarize the entire resolved scope using one or many bounded batches.

        Args:
            instruction: Original user summary focus, not factual evidence.
            scope: Authorized PDF versions and pages resolved before collection.

        Returns:
            One grounded summary with original PDF citations, or NO_EVIDENCE
            when a complete supported summary cannot be generated.

        Raises:
            ValueError: Invalid request or an inconsistent database scope.
            InvalidGenerationOutput: Invalid batch citations or missing merge parts.
            RuntimeError: Provider or data failures; no partial summary is returned.
        """
        if not instruction.strip():
            raise ValueError("summary instruction must not be blank")
        evidence = self._retrieval_service.collect_for_summary(scope=scope)
        if not evidence:
            return GroundedAnswerResult(status=AnswerStatus.NO_EVIDENCE)
        prompt = "Summarize the supplied authorized pages. User request: " + instruction
        if len(evidence) <= SUMMARY_BATCH_CHUNKS:
            generated = await self._generation_client.generate_answer(
                instruction=prompt, evidence=evidence
            )
            if generated.answer is None:
                return GroundedAnswerResult(status=AnswerStatus.NO_EVIDENCE)
            return GroundedAnswerResult(
                status=AnswerStatus.ANSWERED,
                answer=generated.answer,
                citations=_citations_from_ids(generated.cited_evidence_ids, evidence),
            )

        # Preserve each portion and its original IDs; intermediate summaries
        # are derived content, never fake RetrievedEvidence or PDF citations.
        parts: list[SummaryPart] = []
        batch_count = (len(evidence) + SUMMARY_BATCH_CHUNKS - 1) // SUMMARY_BATCH_CHUNKS
        for batch_index in range(batch_count):
            start = batch_index * SUMMARY_BATCH_CHUNKS
            batch = evidence[start : start + SUMMARY_BATCH_CHUNKS]
            generated = await self._generation_client.generate_answer(
                instruction=(
                    f"Summarize portion {batch_index + 1}/{batch_count} of the authorized "
                    "scope. Cover the relevant content of this portion without requiring "
                    "the rest of the document. Be concise. User request: " + instruction
                ),
                evidence=batch,
            )
            if generated.answer is None:
                return GroundedAnswerResult(status=AnswerStatus.NO_EVIDENCE)
            _citations_from_ids(generated.cited_evidence_ids, batch)
            parts.append(
                SummaryPart(
                    part_id=f"batch:{batch_index + 1}",
                    text=generated.answer,
                    source_evidence_ids=generated.cited_evidence_ids,
                )
            )

        level = 0
        while len(parts) > 1:
            level += 1
            merged_parts: list[SummaryPart] = []
            for start in range(0, len(parts), SUMMARY_MERGE_FAN_IN):
                group = tuple(parts[start : start + SUMMARY_MERGE_FAN_IN])
                if len(group) == 1:
                    merged_parts.append(group[0])
                    continue
                merged = await self._generation_client.merge_summaries(
                    instruction=instruction, parts=group
                )
                if merged.answer is None:
                    return GroundedAnswerResult(status=AnswerStatus.NO_EVIDENCE)
                # Every part must contribute to a full-scope summary. Never
                # invent a source or silently accept an incomplete merge.
                if len(merged.cited_evidence_ids) != len(group) or set(
                    merged.cited_evidence_ids
                ) != {part.part_id for part in group}:
                    raise InvalidGenerationOutput("summary merge did not cite all supplied parts")
                original_ids = tuple(
                    dict.fromkeys(
                        source_id for part in group for source_id in part.source_evidence_ids
                    )
                )
                merged_parts.append(
                    SummaryPart(
                        part_id=f"merge:{level}:{start // SUMMARY_MERGE_FAN_IN + 1}",
                        text=merged.answer,
                        source_evidence_ids=original_ids,
                    )
                )
            parts = merged_parts
        final = parts[0]
        return GroundedAnswerResult(
            status=AnswerStatus.ANSWERED,
            answer=final.text,
            citations=_citations_from_ids(final.source_evidence_ids, evidence),
        )


def _answer_scopes(scope: AuthorizedScope) -> tuple[AuthorizedScope, ...]:
    """Build bounded retrieval stages without extending Java's authorization.

    Args:
        scope: Immutable documents/versions/pages supplied by Java. Only Course
            Material with current-page context uses staged retrieval.

    Returns:
        Unique scopes in order: current slide page, allowed primary-slide pages,
        then the full scope including linked support. Personal RAG keeps one scope.

    Raises:
        ValueError: If a constructed scope is inconsistent with authorization.
    """
    if scope.current_document_id is None or any(
        document.source_type is not SourceType.COURSE_MATERIAL_PDF for document in scope.documents
    ):
        return (scope,)
    primary = next(
        document
        for document in scope.documents
        if document.document_id == scope.current_document_id
    )
    page_document = primary.model_copy(update={"allowed_pages": (scope.current_page_number,)})
    page_scope = AuthorizedScope(
        actor_id=scope.actor_id,
        documents=(page_document,),
        current_document_id=scope.current_document_id,
        current_page_number=scope.current_page_number,
    )
    primary_scope = AuthorizedScope(
        actor_id=scope.actor_id,
        documents=(primary,),
        current_document_id=scope.current_document_id,
        current_page_number=scope.current_page_number,
    )
    stages = [page_scope]
    for candidate in (primary_scope, scope):
        if candidate != stages[-1]:
            stages.append(candidate)
    return tuple(stages)


class GroundedQuizService:
    """Generate validated MCQ_SINGLE drafts without changing Quiz lifecycle."""

    def __init__(
        self,
        *,
        retrieval_service: RetrievalService,
        generation_client: QuizGenerationClient,
    ) -> None:
        """Create a grounded quiz-generation service.

        Args:
            retrieval_service: Authorized evidence retrieval service.
            generation_client: Structured quiz-generation provider.

        Returns:
            None.

        Raises:
            None.
        """

        self._retrieval_service = retrieval_service
        self._generation_client = generation_client

    async def generate(
        self,
        *,
        instruction: str,
        args: QuizGenerationArgs,
        scope: AuthorizedScope,
        retrieval_limit: int = 20,
    ) -> QuizDraft | None:
        """Generate a grounded Quiz draft or return None when evidence is absent.

        Args:
            instruction: User prompt used only as retrieval and generation context.
            args: Trusted question count, difficulty, and optional topic from Java.
            scope: Documents and pages authorized by Java.
            retrieval_limit: Maximum evidence chunks, between 1 and 50.

        Returns:
            Validated MCQ_SINGLE Quiz draft, or None for NO_EVIDENCE.

        Raises:
            ValueError: If prompt or retrieval limits are invalid.
            InvalidGenerationOutput: If count, uniqueness, or citation checks fail.
            RuntimeError: If embedding, retrieval, or generation fails.
        """

        normalized_instruction = instruction.strip()
        if not normalized_instruction:
            raise ValueError("instruction must not be blank")
        retrieval_query = " ".join(
            part for part in (normalized_instruction, args.topic) if part is not None
        )
        evidence = await self._retrieval_service.retrieve(
            query=retrieval_query,
            scope=scope,
            limit=retrieval_limit,
        )
        if not evidence:
            return None

        generated = await self._generation_client.generate_quiz(
            args=args,
            evidence=evidence,
        )
        if not generated.questions:
            return None
        if len(generated.questions) != args.question_count:
            raise InvalidGenerationOutput("provider returned an unexpected question count")
        normalized_questions = {
            question.question.strip().casefold() for question in generated.questions
        }
        if len(normalized_questions) != len(generated.questions):
            raise InvalidGenerationOutput("provider returned duplicate questions")

        questions = tuple(
            QuizQuestionDraft(
                question=question.question.strip(),
                options=question.options,
                correct_option_index=question.correct_option_index,
                explanation=question.explanation.strip(),
                citations=_citations_from_ids(question.cited_evidence_ids, evidence),
                image=_image_reference_from_id(
                    evidence_id=question.image_evidence_id,
                    alt_text=question.image_alt_text,
                    cited_evidence_ids=question.cited_evidence_ids,
                    evidence=evidence,
                ),
            )
            for question in generated.questions
        )
        return QuizDraft(title=generated.title.strip(), questions=questions)


def _citations_from_ids(
    cited_evidence_ids: tuple[str, ...],
    evidence: tuple[RetrievedEvidence, ...],
) -> tuple[Citation, ...]:
    """Map provider-selected evidence identifiers to trusted citations.

    Args:
        cited_evidence_ids: Evidence identifiers selected by the provider.
        evidence: Authorized chunks supplied to that provider call.

    Returns:
        Deduplicated citations assembled from trusted evidence fields.

    Raises:
        InvalidGenerationOutput: If a citation is missing or outside supplied evidence.
    """

    evidence_by_id = {item.evidence_id: item for item in evidence}
    citations: list[Citation] = []
    seen: set[tuple[object, ...]] = set()
    for evidence_id in cited_evidence_ids:
        item = evidence_by_id.get(evidence_id)
        if item is None:
            raise InvalidGenerationOutput("provider cited evidence outside the retrieved scope")
        key = (
            item.document_id,
            item.document_version,
            item.page_number,
            item.excerpt,
        )
        if key in seen:
            continue
        seen.add(key)
        citations.append(
            Citation(
                document_id=item.document_id,
                document_version=item.document_version,
                page_number=item.page_number,
                excerpt=_citation_excerpt(item.excerpt),
            )
        )
    if not citations:
        raise InvalidGenerationOutput("provider output must cite at least one evidence chunk")
    return tuple(citations)


def _citation_excerpt(source: str) -> str:
    """Bound a trusted source excerpt without cutting its last word.

    Args:
        source: Non-empty text of one authorized retrieved chunk.

    Returns:
        Original source text up to 1,200 characters, ending at a sentence or
        word boundary where possible; an ellipsis marks truncation.

    Raises:
        None. The source was validated by RetrievedEvidence.
    """
    text = source.strip()
    if len(text) <= 1200:
        return text
    limit = 1198
    sentence_ends = tuple(
        match.end() for match in re.finditer(r"[.!?](?=\s|$)", text[:limit])
        if match.end() >= limit // 2
    )
    if sentence_ends:
        end = sentence_ends[-1]
    else:
        end = max((index for index in range(limit) if text[index].isspace()), default=limit)
    return text[:end].rstrip() + " …"


def _image_reference_from_id(
    *,
    evidence_id: str | None,
    alt_text: str | None,
    cited_evidence_ids: tuple[str, ...],
    evidence: tuple[RetrievedEvidence, ...],
) -> QuizImageReference | None:
    """Map one provider-selected visual evidence ID to trusted page metadata.

    Args:
        evidence_id: Optional evidence identifier selected by the provider.
        alt_text: Optional concise accessible description generated from the same evidence.
        cited_evidence_ids: Evidence identifiers cited by the same question.
        evidence: Authorized chunks supplied to the provider call.

    Returns:
        A full-page normalized image reference, or None when no image is required.

    Raises:
        InvalidGenerationOutput: If the ID is unknown, not visual evidence, or alt text is absent.
    """

    if evidence_id is None and alt_text is None:
        return None
    if evidence_id is None or alt_text is None:
        raise InvalidGenerationOutput("image evidence ID and alt text must be supplied together")
    if evidence_id not in cited_evidence_ids:
        raise InvalidGenerationOutput("image evidence must also be cited by the question")
    item = next((candidate for candidate in evidence if candidate.evidence_id == evidence_id), None)
    if item is None:
        raise InvalidGenerationOutput(
            "provider selected image evidence outside the retrieved scope"
        )
    if "[Sơ đồ/Hình ảnh trang" not in item.excerpt:
        raise InvalidGenerationOutput("provider selected image evidence without a visual caption")
    return QuizImageReference(
        document_id=item.document_id,
        document_version=item.document_version,
        page_number=item.page_number,
        bbox=NormalizedBoundingBox(x=0.0, y=0.0, width=1.0, height=1.0),
        alt_text=alt_text.strip(),
    )
