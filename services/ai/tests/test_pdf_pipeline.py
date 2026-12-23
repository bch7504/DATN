"""Synthetic tests for PDF extraction and page-bounded chunking."""

from io import BytesIO

import pymupdf
import pytest
from pypdf import PdfWriter
from reportlab.pdfgen import canvas

from app.pipelines.chunking import chunk_pages
from app.pipelines.parsers.pdf import PdfProcessingError, _normalize_text, extract_pdf_pages
from app.pipelines.parsers.pdf_layout import _repair_inferred_spaces, extract_page_layout
from app.schemas.documents import ExtractedPage


def test_word_boundary_chunking_never_skips_characters() -> None:
    """A soft split before the hard limit must not lose text between successive chunks."""
    text = "a" * 60 + " " + "b" * 80 + " " + "c" * 80
    chunks = chunk_pages(
        (ExtractedPage(page_number=1, text=text),), max_characters=100, overlap_characters=0
    )
    assert "".join(chunk.text for chunk in chunks).replace(" ", "") == text.replace(" ", "")


def _text_pdf(*page_texts: str) -> bytes:
    """Build an in-memory PDF containing synthetic text.

    Args:
        page_texts: Text written to consecutive PDF pages.

    Returns:
        Valid PDF bytes with an extractable text layer.

    Raises:
        None.
    """

    output = BytesIO()
    document = canvas.Canvas(output)
    for page_text in page_texts:
        document.drawString(72, 760, page_text)
        document.showPage()
    document.save()
    return output.getvalue()


def _encrypted_pdf() -> bytes:
    """Build an encrypted synthetic PDF without external files.

    Args:
        None.

    Returns:
        Encrypted PDF bytes.

    Raises:
        None.
    """

    output = BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.encrypt("synthetic-password")
    writer.write(output)
    return output.getvalue()


def test_extract_pdf_pages_preserves_page_numbers() -> None:
    """Verify extraction preserves source page numbers and normalized text."""

    pages = extract_pdf_pages(
        _text_pdf("ACID guarantees transactions.", "Isolation prevents conflicts.")
    )

    assert [(page.page_number, page.text) for page in pages] == [
        (1, "ACID guarantees transactions."),
        (2, "Isolation prevents conflicts."),
    ]


def test_normalize_text_replaces_postgresql_unsupported_control_characters() -> None:
    """Extracted NUL/control bytes cannot break otherwise valid PDF indexing."""

    assert _normalize_text("Cổng\x00logic\x07 số\nDòng hai") == "Cổng logic số\nDòng hai"


def test_extract_pdf_pages_rejects_encrypted_pdf() -> None:
    """Verify encrypted PDFs return the stable PDF_ENCRYPTED code."""

    with pytest.raises(PdfProcessingError) as captured:
        extract_pdf_pages(_encrypted_pdf())

    assert captured.value.code == "PDF_ENCRYPTED"


def test_extract_pdf_pages_requires_text_layer() -> None:
    """Verify image-only or blank PDFs are rejected without OCR fallback."""

    output = BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.write(output)

    with pytest.raises(PdfProcessingError) as captured:
        extract_pdf_pages(output.getvalue())

    assert captured.value.code == "PDF_TEXT_REQUIRED"


def test_chunk_pages_keeps_chunks_inside_source_page() -> None:
    """Verify chunks are ordered and never combine two page locations."""

    pages = (
        ExtractedPage(page_number=1, text="alpha " * 80),
        ExtractedPage(page_number=2, text="beta " * 80),
    )

    chunks = chunk_pages(pages, max_characters=120, overlap_characters=20)

    assert len(chunks) > 2
    assert [chunk.chunk_index for chunk in chunks] == list(range(len(chunks)))
    assert {chunk.page_number for chunk in chunks} == {1, 2}
    assert all(("alpha" in chunk.text) ^ ("beta" in chunk.text) for chunk in chunks)


def test_overlap_starts_at_complete_words_and_prefers_complete_sentences() -> None:
    """New evidence must not begin with a fragment from the overlap offset."""
    sentences = [f"Câu {index} giải thích nội dung trang tài liệu." for index in range(10)]
    source = " ".join(sentences)
    chunks = chunk_pages(
        (ExtractedPage(page_number=1, text=source),),
        max_characters=130,
        overlap_characters=37,
    )
    assert len(chunks) > 2
    assert all(chunk.text.startswith("Câu ") for chunk in chunks)
    assert all(len(chunk.text) <= 130 for chunk in chunks)


def test_pdf_spacing_repair_uses_only_inferred_gaps() -> None:
    """Fix split Vietnamese syllables without joining genuine PDF word spaces."""
    raw = "Đ ặc điểm của mạch tr ong số. Cổng logic có A + B.\n"
    literal = "Đặc điểm của mạch trong số. Cổng logic có A + B.\n"
    assert _repair_inferred_spaces(raw, literal) == literal
    assert _repair_inferred_spaces("cổng logic", "cổnglogic") == "cổng logic"
    assert _repair_inferred_spaces("A + B = C", "A+B=C") == "A + B = C"
    assert _repair_inferred_spaces(
        "Trong phép cộng, m a là ký hiệu.", "Trong phép cộng, ma là ký hiệu."
    ) == "Trong phép cộng, m a là ký hiệu."
    assert _repair_inferred_spaces("Đ ặc điểm", "Đặc điễm") == "Đ ặc điểm"


def test_layout_repairs_inferred_letter_gap_but_preserves_real_spaces() -> None:
    """A synthetic text-layer PDF reproduces the split citation source."""
    output = BytesIO()
    document = canvas.Canvas(output)
    document.drawString(50, 700, "D")
    document.drawString(61, 700, "ébut de chapitre")
    document.showPage()
    document.save()
    with pymupdf.open(stream=output.getvalue(), filetype="pdf") as source:
        layout = extract_page_layout(source[0], page_number=1)
    assert layout.text == "Début de chapitre"
