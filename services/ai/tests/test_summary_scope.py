"""Synthetic tests of summary target narrowing and wire validation."""

import unittest
from uuid import uuid4

from pydantic import ValidationError

from app.repositories.models import SourceType
from app.schemas.api import AuthorizedDocumentRequest
from app.schemas.grounding import AuthorizedDocument, AuthorizedScope, RetrievedEvidence
from app.schemas.orchestration import SummaryTarget, SummaryTargetKind
from app.services.summary_scope import explicit_narrowing_requested, resolve_summary_scope


class SummaryScopeTest(unittest.TestCase):
    """Exercise deterministic target resolution with no external provider or database."""

    def setUp(self) -> None:
        """Create isolated actor metadata."""
        self.owner = uuid4()

    def document(
        self, name: str, pages: int = 20, allowed: tuple[int, ...] | None = None
    ) -> AuthorizedDocument:
        """Build authorized synthetic document metadata."""
        return AuthorizedDocument(
            document_id=uuid4(),
            document_version=1,
            owner_id=self.owner,
            source_type=SourceType.PERSONAL_PDF,
            display_name=name,
            file_name=name + ".pdf",
            page_count=pages,
            allowed_pages=allowed,
        )

    def head(self, document: AuthorizedDocument, page: int, text: str) -> RetrievedEvidence:
        """Build a synthetic page preview with source identity."""
        return RetrievedEvidence(
            evidence_id=f"chunk:{uuid4()}",
            document_id=document.document_id,
            document_version=document.document_version,
            owner_id=document.owner_id,
            source_type=document.source_type,
            page_number=page,
            chunk_index=page - 1,
            excerpt=text,
            relevance_score=1.0,
        )

    def resolve(
        self,
        documents: tuple[AuthorizedDocument, ...],
        target: SummaryTarget,
        previews: tuple[RetrievedEvidence, ...] = (),
    ) -> AuthorizedScope | None:
        """Use only supplied synthetic previews as the repository result."""
        return resolve_summary_scope(
            target=target,
            scope=AuthorizedScope(actor_id=self.owner, documents=documents),
            page_heads=lambda *, scope: previews,
        )

    def test_five_pdfs_only_chapter_one(self) -> None:
        """Selecting five chapters must not summarize four unrequested chapters."""
        documents = tuple(self.document(f"Chương {n} - RAG") for n in range(1, 6))
        resolved = self.resolve(
            documents, SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=1)
        )
        self.assertIsNotNone(resolved)
        assert resolved is not None
        self.assertEqual(resolved.documents, (documents[0],))

    def test_filename_match(self) -> None:
        """Resolve a case- and accent-insensitive filename."""
        doc = self.document("Tài liệu AI")
        resolved = self.resolve(
            (doc, self.document("Toán")),
            SummaryTarget(kind=SummaryTargetKind.DOCUMENT, document_names=("tai lieu ai.pdf",)),
        )
        assert resolved is not None
        self.assertEqual(resolved.documents, (doc,))

    def test_ambiguous_filename(self) -> None:
        """Similar multiple names require clarification, not a guessed subset."""
        result = self.resolve(
            (self.document("RAG 1"), self.document("RAG 2")),
            SummaryTarget(kind=SummaryTargetKind.DOCUMENT, document_names=("RAG",)),
        )
        self.assertIsNone(result)

    def test_chapter_inside_pdf(self) -> None:
        """Collect the full page interval between consecutive chapter headings."""
        doc = self.document("Giáo trình", 30)
        previews = (
            self.head(doc, 1, "Mục lục\nChương 1 - RAG....3\nChương 2 - Vector....11"),
            self.head(doc, 3, "Chương 1: RAG\nNội dung"),
            self.head(doc, 4, "Chương 1: RAG\nTiếp theo"),
            self.head(doc, 11, "CHƯƠNG 2: Vector Search"),
        )
        result = self.resolve(
            (doc,), SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=1), previews
        )
        assert result is not None
        self.assertEqual(result.documents[0].allowed_pages, tuple(range(3, 11)))

    def test_last_chapter(self) -> None:
        """A final recognized consecutive chapter may end at the trusted page count."""
        doc = self.document("Giáo trình", 30)
        previews = (self.head(doc, 1, "Chapter 1"), self.head(doc, 11, "Chapter 2"))
        result = self.resolve(
            (doc,), SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=2), previews
        )
        assert result is not None
        self.assertEqual(result.documents[0].allowed_pages, tuple(range(11, 31)))

    def test_unknown_boundary(self) -> None:
        """An isolated heading does not establish the scope's end."""
        doc = self.document("Giáo trình")
        result = self.resolve(
            (doc,), SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=1),
            (self.head(doc, 3, "Chương 1"),),
        )
        self.assertIsNone(result)

    def test_two_pdfs_have_chapter_one(self) -> None:
        """Even an incomplete competing match makes chapter selection ambiguous."""
        first, second = self.document("A"), self.document("B")
        result = self.resolve(
            (first, second), SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=1),
            (self.head(first, 1, "Chương 1"), self.head(first, 8, "Chương 2"),
             self.head(second, 1, "Chương 1")),
        )
        self.assertIsNone(result)

    def test_page_range_no_authorization_expansion(self) -> None:
        """Never expand the source page allow-list."""
        doc = self.document("A", 10, (1, 2, 3, 4, 5))
        target = SummaryTarget(kind=SummaryTargetKind.PAGE_RANGE, start_page=2, end_page=6)
        self.assertIsNone(self.resolve((doc,), target))

    def test_page_range_valid(self) -> None:
        """Use the requested range, without including other permitted pages."""
        doc = self.document("A", 10, tuple(range(1, 11)))
        result = self.resolve(
            (doc,), SummaryTarget(kind=SummaryTargetKind.PAGE_RANGE, start_page=2, end_page=4)
        )
        assert result is not None
        self.assertEqual(result.documents[0].allowed_pages, (2, 3, 4))

    def test_wrong_owner_preview_rejected(self) -> None:
        """Ignore a preview that does not belong to the trusted owner."""
        doc = self.document("A")
        wrong = self.head(doc, 1, "Chương 1").model_copy(update={"owner_id": uuid4()})
        self.assertIsNone(self.resolve(
            (doc,), SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=1),
            (wrong, self.head(doc, 5, "Chương 2")),
        ))

    def test_unresolved_target(self) -> None:
        """An unresolved target must not fall back to all selected documents."""
        self.assertIsNone(self.resolve(
            (self.document("A"),), SummaryTarget(kind=SummaryTargetKind.UNRESOLVED)
        ))

    def test_wire_metadata_and_invalid_range(self) -> None:
        """Validate additive Java/Python scope fields and malformed summary args."""
        doc = self.document("A")
        wire = AuthorizedDocumentRequest.model_validate({
            "documentId": str(doc.document_id), "documentVersion": 1,
            "ownerId": str(self.owner), "sourceType": "PERSONAL_PDF",
            "displayName": "A", "fileName": "A.pdf", "pageCount": 20,
        })
        self.assertEqual(wire.to_domain(), doc)
        with self.assertRaises(ValidationError):
            SummaryTarget(kind=SummaryTargetKind.PAGE_RANGE, start_page=10, end_page=2)
        with self.assertRaises(ValidationError):
            AuthorizedDocumentRequest.model_validate(
                {**wire.model_dump(by_alias=True), "pageCount": 0}
            )

    def test_explicit_narrowing_guard(self) -> None:
        """Do not interpret a numeric chapter/page request as all-selected."""
        self.assertTrue(explicit_narrowing_requested("Tóm tắt chương 1"))
        self.assertTrue(explicit_narrowing_requested("Tóm tắt trang 3 đến 7"))
        self.assertFalse(explicit_narrowing_requested("Tóm tắt tất cả tài liệu"))
