"""Page-bounded PDF text and visual extraction using PyMuPDF and a Vision provider."""

import asyncio
import math
import re
from dataclasses import dataclass

import pymupdf

from app.clients.protocols import VisionCaptionClient
from app.pipelines.parsers.pdf import PdfProcessingError
from app.pipelines.parsers.pdf_layout import extract_page_layout
from app.schemas.documents import ExtractedPage, ParsedPdf

LATEX_PATTERN = re.compile(r"\$\$[^$]+\$\$|(?<!\$)\$[^$\n]+\$(?!\$)")


@dataclass(frozen=True)
class _PageDraft:
    """Text-layer page metadata held until bounded Vision calls complete."""

    page_number: int
    text: str
    tables: tuple[str, ...]
    block_count: int
    table_count: int
    vision_status: str


async def parse_pdf_multimodal(
    content: bytes,
    *,
    max_bytes: int = 50 * 1024 * 1024,
    max_pages: int = 500,
    max_text_characters: int = 2_000_000,
    vision_client: VisionCaptionClient | None = None,
    min_image_dimension: int = 100,
    max_vision_pages: int = 100,
    vision_concurrency: int = 3,
    vision_timeout_seconds: float = 20.0,
    max_vision_context_characters: int = 400,
    max_vision_caption_characters: int = 4_000,
    render_scale: float = 1.5,
    max_render_pixels: int = 4_000_000,
    max_tables_per_page: int = 20,
    max_table_cells_per_page: int = 2_000,
) -> ParsedPdf:
    """Extract text and visual technical descriptions from PDF pages without OCR.

    Args:
        content: Complete PDF bytes from authorized source.
        max_bytes: Maximum accepted file size in bytes (default 50 MiB).
        max_pages: Maximum allowed total pages in PDF (default 500).
        max_text_characters: Maximum cumulative characters allowed.
        vision_client: Optional Vision LLM client to describe diagrams/schematics.
        min_image_dimension: Minimum pixel width/height to filter out small icons.
        max_vision_pages: Maximum page-level Vision calls for one document.
        vision_concurrency: Maximum simultaneous Vision requests, from 1 to 8.
        vision_timeout_seconds: Maximum provider wait time for one visual page.
        max_vision_context_characters: Maximum text-layer context sent with one image.
        max_vision_caption_characters: Maximum accepted provider caption length.
        render_scale: Preferred raster scale for page-level Vision input.
        max_render_pixels: Maximum rendered pixels per page before scale is reduced.
        max_tables_per_page: Maximum tables extracted from one page.
        max_table_cells_per_page: Maximum cells extracted across tables on one page.

    Returns:
        ParsedPdf containing page count and extracted pages enriched with visual captions.

    Raises:
        PdfProcessingError: If PDF is invalid, encrypted, oversized, or empty.
        ValueError: If resource limit parameters are invalid.
    """
    if (
        min(
            max_bytes,
            max_pages,
            max_text_characters,
            min_image_dimension,
            max_vision_pages,
            max_vision_context_characters,
            max_vision_caption_characters,
            max_render_pixels,
            max_tables_per_page,
            max_table_cells_per_page,
        )
        <= 0
    ):
        raise ValueError("PDF resource limits must be positive")
    if not 0.5 <= render_scale <= 3.0:
        raise ValueError("render_scale must be between 0.5 and 3.0")
    if not 0.1 <= vision_timeout_seconds <= 120:
        raise ValueError("vision_timeout_seconds must be between 0.1 and 120")
    if not 1 <= vision_concurrency <= 8:
        raise ValueError("vision_concurrency must be between 1 and 8")
    if not content:
        raise PdfProcessingError(code="PDF_EMPTY", message="PDF file is empty")
    if len(content) > max_bytes:
        raise PdfProcessingError(
            code="PDF_TOO_LARGE",
            message="PDF exceeds the configured size limit",
        )
    if not content.startswith(b"%PDF-"):
        raise PdfProcessingError(
            code="PDF_INVALID",
            message="File is not a valid PDF",
        )

    vision_tasks: dict[int, asyncio.Task[tuple[str, str | None]]] = {}
    try:
        doc = pymupdf.open(stream=content, filetype="pdf")
    except Exception as error:
        raise PdfProcessingError(
            code="PDF_INVALID",
            message="Failed to parse PDF document structure",
        ) from error

    try:
        if doc.is_encrypted:
            raise PdfProcessingError(
                code="PDF_ENCRYPTED",
                message="Encrypted PDF files are not supported",
            )

        page_count = len(doc)
        if page_count < 1:
            raise PdfProcessingError(code="PDF_EMPTY", message="PDF contains no pages")
        if page_count > max_pages:
            raise PdfProcessingError(
                code="PDF_TOO_MANY_PAGES",
                message=f"PDF contains {page_count} pages, exceeding the limit of {max_pages}",
            )

        page_drafts: list[_PageDraft] = []
        base_characters = 0
        vision_page_count = 0
        text_layer_page_count = 0
        vision_semaphore = asyncio.Semaphore(vision_concurrency)

        for page_index in range(page_count):
            page = doc[page_index]
            page_number = page_index + 1

            # 1. Extract reading-order blocks and tables without duplicating table cells.
            layout = extract_page_layout(
                page,
                page_number=page_number,
                max_tables=max_tables_per_page,
                max_table_cells=max_table_cells_per_page,
            )
            clean_text = layout.text
            if clean_text or layout.tables:
                text_layer_page_count += 1

            # Render at most once per visual page. This also covers vector diagrams, which
            # are not returned by page.get_images(), and avoids one provider call per tiny
            # image fragment in exported lecture PDFs.
            has_visual_content = _has_visual_content(page, min_image_dimension=min_image_dimension)
            vision_status = "NOT_VISUAL"
            if has_visual_content and vision_client is None:
                vision_status = "DISABLED"
            elif has_visual_content and vision_client is not None:
                vision_page_count += 1
                if vision_page_count > max_vision_pages:
                    if vision_tasks:
                        await asyncio.gather(*vision_tasks.values())
                    raise PdfProcessingError(
                        code="PDF_VISION_PAGE_LIMIT",
                        message="PDF exceeds the configured visual page limit",
                    )
                vision_status = "PENDING"
                vision_tasks[page_number] = asyncio.create_task(
                    _caption_visual_page(
                        doc=doc,
                        page_index=page_index,
                        context=clean_text[:max_vision_context_characters],
                        vision_client=vision_client,
                        semaphore=vision_semaphore,
                        timeout_seconds=vision_timeout_seconds,
                        max_caption_characters=max_vision_caption_characters,
                        render_scale=render_scale,
                        max_render_pixels=max_render_pixels,
                    )
                )

            base_parts = [clean_text, *layout.tables]
            base_characters += len("\n\n".join(part for part in base_parts if part).strip())
            if base_characters > max_text_characters:
                raise PdfProcessingError(
                    code="PDF_TEXT_TOO_LARGE",
                    message="PDF exceeds maximum allowed extracted text length",
                )
            page_drafts.append(_PageDraft(page_number, clean_text, layout.tables,
                                           layout.block_count, layout.table_count, vision_status))

        task_results = await asyncio.gather(*vision_tasks.values()) if vision_tasks else []
        vision_results = dict(zip(vision_tasks, task_results, strict=True))
        extracted_pages: list[ExtractedPage] = []
        cumulative_characters = 0
        for draft in page_drafts:
            vision_status, caption = vision_results.get(
                draft.page_number, (draft.vision_status, None)
            )
            page_parts = [draft.text, *draft.tables]
            if caption is not None:
                page_parts.append(f"[Sơ đồ/Hình ảnh trang {draft.page_number}]:\n{caption}")
            full_page_text = "\n\n".join(part for part in page_parts if part).strip()
            if full_page_text:
                cumulative_characters += len(full_page_text)
                if cumulative_characters > max_text_characters:
                    raise PdfProcessingError(
                        code="PDF_TEXT_TOO_LARGE",
                        message="PDF exceeds maximum allowed extracted text length",
                    )
                extracted_pages.append(
                    ExtractedPage(
                        page_number=draft.page_number,
                        text=full_page_text,
                        layout_block_count=draft.block_count,
                        table_count=draft.table_count,
                        vision_caption_count=int(caption is not None),
                        vision_status=vision_status,
                        contains_latex=bool(LATEX_PATTERN.search(full_page_text)),
                    )
                )

        # Vision is enrichment, never a replacement for the required PDF text layer.
        # Deliberately ignore provider captions when enforcing this gate.
        if text_layer_page_count == 0:
            raise PdfProcessingError(
                code="PDF_TEXT_REQUIRED",
                message="PDF must contain an extractable text layer",
            )

        if not extracted_pages:
            raise PdfProcessingError(
                code="PDF_TEXT_REQUIRED",
                message="PDF must contain extractable text content",
            )

        return ParsedPdf(page_count=page_count, pages=tuple(extracted_pages))

    finally:
        for task in vision_tasks.values():
            if not task.done():
                task.cancel()
        if vision_tasks:
            await asyncio.gather(*vision_tasks.values(), return_exceptions=True)
        doc.close()


async def _caption_visual_page(
    *,
    doc: pymupdf.Document,
    page_index: int,
    context: str,
    vision_client: VisionCaptionClient,
    semaphore: asyncio.Semaphore,
    timeout_seconds: float,
    max_caption_characters: int,
    render_scale: float,
    max_render_pixels: int,
) -> tuple[str, str | None]:
    """Describe one authorized page under the shared bounded provider slot.

    Args:
        doc: Open PDF owned by the parser; page_index: zero-based page number.
        context: bounded text-layer context; vision_client: configured provider.
        semaphore: request concurrency bound; timeout_seconds: per-page timeout.
        max_caption_characters: accepted caption limit; render_scale: preferred raster scale.
        max_render_pixels: hard raster pixel limit.
    Returns:
        CAPTIONED and caption, or FAILED and None; no document content is logged.
    Raises:
        asyncio.CancelledError when the parent parse is cancelled.
    """
    async with semaphore:
        try:
            image_bytes = _render_page_png(
                doc[page_index], render_scale=render_scale, max_render_pixels=max_render_pixels
            )
            caption = await asyncio.wait_for(
                vision_client.describe_image(
                    image_bytes=image_bytes, mime_type="image/png", context=context
                ), timeout=timeout_seconds
            )
            normalized = caption.strip()
            if not normalized or len(normalized) > max_caption_characters:
                return "FAILED", None
            return "CAPTIONED", normalized
        except Exception:
            # Vision enriches the required text layer; provider failures leave that layer intact.
            return "FAILED", None


def _has_visual_content(page: pymupdf.Page, *, min_image_dimension: int) -> bool:
    """Detect a page that needs one page-level Vision description.

    Args:
        page: Open PyMuPDF page owned by the current parser call.
        min_image_dimension: Minimum embedded-image width and height.

    Returns:
        True when the page contains vector drawings or a non-trivial embedded image.

    Raises:
        None. PyMuPDF inspection failures are treated as no visual enrichment.
    """

    try:
        if page.get_drawings():
            return True
        return any(
            image[2] >= min_image_dimension and image[3] >= min_image_dimension
            for image in page.get_images(full=True)
        )
    except Exception:
        return False


def _render_page_png(
    page: pymupdf.Page,
    *,
    render_scale: float,
    max_render_pixels: int,
) -> bytes:
    """Render one complete page to bounded RGB PNG bytes for Vision.

    Args:
        page: Open PyMuPDF page owned by the current parser call.
        render_scale: Preferred raster scale from 0.5 to 3.0.
        max_render_pixels: Hard upper bound for width multiplied by height.

    Returns:
        Non-empty PNG bytes containing the complete page.

    Raises:
        ValueError: If render settings are invalid.
        RuntimeError: If PyMuPDF returns an empty image.
    """

    if not 0.5 <= render_scale <= 3.0 or max_render_pixels <= 0:
        raise ValueError("invalid page render limits")
    page_pixels = max(1.0, page.rect.width * page.rect.height)
    bounded_scale = min(render_scale, math.sqrt(max_render_pixels / page_pixels))
    if bounded_scale <= 0:
        raise RuntimeError("page render scale is invalid")
    pixmap = page.get_pixmap(
        matrix=pymupdf.Matrix(bounded_scale, bounded_scale),
        colorspace=pymupdf.csRGB,
        alpha=False,
    )
    content = pixmap.tobytes("png")
    if not content:
        raise RuntimeError("page renderer returned no image")
    return content
