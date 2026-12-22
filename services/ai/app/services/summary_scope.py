"""Resolve a structured summary target without expanding Java authorization."""

import re
import unicodedata
from dataclasses import dataclass
from typing import Protocol

from app.schemas.grounding import AuthorizedDocument, AuthorizedScope, RetrievedEvidence
from app.schemas.orchestration import SummaryTarget, SummaryTargetKind

_CHAPTER = re.compile(r"\b(?:chuong|chapter)\s+(\d{1,3})\b(?:\s*[:.\-–]\s*|\s+|$)(.*)")
_PAGE_SELECTOR = re.compile(r"\b(?:chuong|chapter|trang|pages?)\s+\d+\b")
_CHAPTER_MARKER = re.compile(r"\b(?:chuong|chapter)\s+\d{1,3}\b")


class PageHeadReader(Protocol):
    """Callback that reads page previews in the supplied Java-authorized scope."""

    def __call__(self, *, scope: AuthorizedScope) -> tuple[RetrievedEvidence, ...]:
        """Return authorized page previews; raises database/limit errors."""


@dataclass(frozen=True)
class _Heading:
    page: int
    number: int
    title: str


def _normalized(value: str) -> str:
    """Normalize Vietnamese accents, case and word separators for deterministic matching."""
    decomposed = unicodedata.normalize("NFKD", value.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c)).replace("đ", "d")


def _words(value: str) -> str:
    """Normalize a filename or title to a whitespace-separated word sequence."""
    value = re.sub(r"\.pdf$", "", _normalized(value).strip())
    return " ".join(re.findall(r"\w+", value.replace("_", " ")))


def _names(document: AuthorizedDocument) -> tuple[str, ...]:
    """Return nonempty authorized title aliases only."""
    return tuple(_words(name) for name in (document.display_name, document.file_name) if name)


def _contains(text: str, phrase: str) -> bool:
    """Return whole-word phrase match after normalization."""
    return bool(phrase) and f" {phrase} " in f" {text} "


def _select_documents(
    documents: tuple[AuthorizedDocument, ...], names: tuple[str, ...]
) -> tuple[AuthorizedDocument, ...] | None:
    """Select uniquely named documents from the supplied scope; None if ambiguous."""
    if not names:
        return documents
    selected: list[AuthorizedDocument] = []
    for name in names:
        normalized = _words(name)
        exact = [doc for doc in documents if normalized in _names(doc)]
        matches = exact or [
            doc for doc in documents
            if any(_contains(alias, normalized) for alias in _names(doc))
        ]
        if len(matches) != 1:
            return None
        if matches[0] not in selected:
            selected.append(matches[0])
    return tuple(selected)


def _chapter_match(number: int, title: str, target: SummaryTarget) -> bool:
    """Match a chapter number and/or explicit title, without fuzzy guesses."""
    return (
        (target.chapter_number is None or number == target.chapter_number)
        and (target.chapter_title is None or _contains(_words(title), _words(target.chapter_title)))
    )


def _named_chapter(document: AuthorizedDocument, target: SummaryTarget) -> bool:
    """Recognize standalone chapter PDFs by a chapter marker in their authorized name."""
    for raw in (document.display_name, document.file_name):
        if not raw:
            continue
        name = _normalized(raw).replace("_", " ")
        if len(_CHAPTER_MARKER.findall(name)) != 1:
            continue
        # A multi-chapter title such as 'Chuong 1-5' is not a standalone chapter.
        if re.search(r"\b(?:chuong|chapter)\s+\d+\s*[-–]\s*\d+", name):
            continue
        markers = list(_CHAPTER.finditer(name))
        if len(markers) == 1 and _chapter_match(
            int(markers[0].group(1)), markers[0].group(2), target
        ):
            return True
    return False


def _page_heading(preview: RetrievedEvidence) -> _Heading | None:
    """Recognize an explicit Arabic-numbered chapter heading near the page start.

    Multiple chapter lines or an identified table of contents are ambiguous.
    """
    lines = [line.strip() for line in _normalized(preview.excerpt).splitlines() if line.strip()]
    if any(
        re.match(r"^(?:muc luc|table of contents|contents)\b", line) for line in lines[:8]
    ):
        return None
    matches: list[tuple[int, str]] = []
    for line in lines[:8]:
        if re.search(r"\.{2,}", line):
            continue
        match = _CHAPTER.match(line.lstrip("#• "))
        if match is not None:
            matches.append((int(match.group(1)), match.group(2).strip()))
    if len(matches) != 1:
        return None
    number, title = matches[0]
    return _Heading(page=preview.page_number, number=number, title=title)


def _page_subset(
    document: AuthorizedDocument, start: int, end: int
) -> AuthorizedDocument | None:
    """Return a complete requested page interval only if it stays within authorization."""
    if start < 1 or end < start or end > 5000:
        return None
    if document.page_count is not None and end > document.page_count:
        return None
    if document.page_count is None and document.allowed_pages is None:
        return None
    pages = tuple(range(start, end + 1))
    if document.allowed_pages is not None and not set(pages).issubset(document.allowed_pages):
        return None
    return document.model_copy(update={"allowed_pages": pages})


def _chapter_interval(
    document: AuthorizedDocument,
    previews: tuple[RetrievedEvidence, ...],
    target: SummaryTarget,
) -> AuthorizedDocument | None:
    """Resolve one chapter from consecutive explicit headings, never from guessed pages."""
    headings: list[_Heading] = []
    for preview in sorted(previews, key=lambda value: value.page_number):
        heading = _page_heading(preview)
        if heading is None:
            continue
        if headings and headings[-1].number == heading.number:
            continue  # repeated slide/page header
        headings.append(heading)
    matches = [i for i, h in enumerate(headings) if _chapter_match(h.number, h.title, target)]
    if len(matches) != 1:
        return None
    index = matches[0]
    start = headings[index].page
    if index + 1 < len(headings):
        following = headings[index + 1]
        if following.number != headings[index].number + 1:
            return None
        end = following.page - 1
    elif index > 0 and headings[index - 1].number + 1 == headings[index].number:
        if document.page_count is None:
            return None
        end = document.page_count
    else:
        return None  # an isolated heading does not establish the chapter's end
    return _page_subset(document, start, end)


def explicit_narrowing_requested(message: str) -> bool:
    """Detect explicit numeric chapter/page selectors as a guard against ALL_SELECTED.

    Args: message: current untrusted user text.
    Returns: True if the request contains an explicit numeric selector.
    Raises: None.
    """
    return _PAGE_SELECTOR.search(_normalized(message)) is not None


def resolve_summary_scope(
    *,
    target: SummaryTarget,
    scope: AuthorizedScope,
    page_heads: PageHeadReader,
) -> AuthorizedScope | None:
    """Resolve user intent against authorized metadata/heading previews before collection.

    Args:
        target: Validated summary intent extracted by the classifier.
        scope: Java-authorized document/version/owner/page scope.
        page_heads: Repository-backed callback accepting only a narrowed scope.
    Returns:
        Authorized scope subset for full collection, or None if unresolved/ambiguous.
    Raises:
        Database errors from page preview collection; no authorization is expanded.
    """
    if target.kind is SummaryTargetKind.ALL_SELECTED:
        return scope
    if target.kind is SummaryTargetKind.UNRESOLVED:
        return None
    documents = _select_documents(scope.documents, target.document_names)
    if not documents:
        return None
    narrowed = AuthorizedScope(actor_id=scope.actor_id, documents=documents)
    if target.kind is SummaryTargetKind.DOCUMENT:
        return narrowed
    if target.kind is SummaryTargetKind.PAGE_RANGE:
        if len(documents) != 1 or target.start_page is None or target.end_page is None:
            return None
        selected = _page_subset(documents[0], target.start_page, target.end_page)
        return AuthorizedScope(actor_id=scope.actor_id, documents=(selected,)) if selected else None
    if target.kind is not SummaryTargetKind.CHAPTER:
        return None
    named = [document for document in documents if _named_chapter(document, target)]
    if len(named) > 1:
        return None
    if len(named) == 1:
        if named[0].allowed_pages is not None:
            # Do not promise a full chapter if Java grants just a subset of its pages.
            if named[0].page_count is None or set(named[0].allowed_pages) != set(
                range(1, named[0].page_count + 1)
            ):
                return None
        return AuthorizedScope(actor_id=scope.actor_id, documents=(named[0],))
    try:
        previews = page_heads(scope=narrowed)
    except ValueError:
        return None
    chapter_matches: list[AuthorizedDocument] = []
    matching_documents = 0
    for document in documents:
        authorized = tuple(
            preview for preview in previews
            if preview.document_id == document.document_id
            and preview.document_version == document.document_version
            and preview.owner_id == document.owner_id
            and preview.source_type == document.source_type
            and (document.allowed_pages is None or preview.page_number in document.allowed_pages)
        )
        if any(
            heading is not None and _chapter_match(heading.number, heading.title, target)
            for heading in map(_page_heading, authorized)
        ):
            matching_documents += 1
        interval = _chapter_interval(document, authorized, target)
        if interval is not None:
            chapter_matches.append(interval)
    if matching_documents != 1 or len(chapter_matches) != 1:
        return None
    return AuthorizedScope(actor_id=scope.actor_id, documents=(chapter_matches[0],))
