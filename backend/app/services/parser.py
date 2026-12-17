import io
from dataclasses import dataclass, field
from pathlib import Path

import pymupdf
from docx import Document as DocxDocument

from app.services.cleaner import clean_scientific_text

LOW_TEXT_CHAR_THRESHOLD = 40


@dataclass(slots=True)
class ParsedPage:
    page_number: int
    raw_text: str
    cleaned_text: str
    raw_char_count: int
    cleaned_char_count: int
    is_low_text_page: bool = False


@dataclass(slots=True)
class ParsedDocument:
    filename: str
    file_type: str
    title: str
    author: str | None
    page_count: int
    is_scanned_suspected: bool = False
    ocr_status: str = "not_needed"
    pages: list[ParsedPage] = field(default_factory=list)

    @property
    def full_text(self) -> str:
        return "\n\n".join(page.cleaned_text for page in self.pages if page.cleaned_text)


def _parse_pdf(data: bytes, filename: str) -> ParsedDocument:
    doc = pymupdf.open(stream=data, filetype="pdf")
    try:
        meta = doc.metadata or {}
        title = (meta.get("title") or Path(filename).stem).strip()
        author = (meta.get("author") or "").strip() or None

        pages: list[ParsedPage] = []
        low_text_pages = 0

        for idx in range(len(doc)):
            page = doc.load_page(idx)
            # Extract text sorted in reading order for scientific multi-column PDFs
            raw_text = page.get_text("text", sort=True) or ""
            cleaned = clean_scientific_text(raw_text)
            has_images = len(page.get_images(full=False)) > 0
            is_low_text = len(cleaned) < LOW_TEXT_CHAR_THRESHOLD and (has_images or len(raw_text.strip()) < LOW_TEXT_CHAR_THRESHOLD)
            if is_low_text:
                low_text_pages += 1

            pages.append(
                ParsedPage(
                    page_number=idx + 1,
                    raw_text=raw_text,
                    cleaned_text=cleaned,
                    raw_char_count=len(raw_text),
                    cleaned_char_count=len(cleaned),
                    is_low_text_page=is_low_text,
                )
            )

        page_count = max(1, len(doc))
        is_scanned = len(pages) > 0 and (
            low_text_pages == len(pages) or (low_text_pages / len(pages)) >= 0.6
        )
        ocr_status = "ocr_recommended" if is_scanned else "not_needed"

        return ParsedDocument(
            filename=filename,
            file_type="pdf",
            title=title or Path(filename).stem,
            author=author,
            page_count=page_count,
            is_scanned_suspected=is_scanned,
            ocr_status=ocr_status,
            pages=pages,
        )
    finally:
        doc.close()


def _parse_docx(data: bytes, filename: str) -> ParsedDocument:
    doc = DocxDocument(io.BytesIO(data))
    props = doc.core_properties
    title = (props.title or Path(filename).stem).strip()
    author = props.author.strip() if props.author else None

    blocks: list[str] = []
    for para in doc.paragraphs:
        if para.text.strip():
            blocks.append(para.text)

    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                blocks.append(" | ".join(cells))

    raw_text = "\n\n".join(blocks)
    cleaned = clean_scientific_text(raw_text)
    pages = [
        ParsedPage(
            page_number=1,
            raw_text=raw_text,
            cleaned_text=cleaned,
            raw_char_count=len(raw_text),
            cleaned_char_count=len(cleaned),
            is_low_text_page=False,
        )
    ]

    return ParsedDocument(
        filename=filename,
        file_type="docx",
        title=title or Path(filename).stem,
        author=author,
        page_count=1,
        is_scanned_suspected=False,
        ocr_status="not_needed",
        pages=pages,
    )


def _parse_txt(data: bytes, filename: str) -> ParsedDocument:
    try:
        raw_text = data.decode("utf-8")
    except UnicodeDecodeError:
        raw_text = data.decode("latin-1", errors="replace")

    cleaned = clean_scientific_text(raw_text)
    pages = [
        ParsedPage(
            page_number=1,
            raw_text=raw_text,
            cleaned_text=cleaned,
            raw_char_count=len(raw_text),
            cleaned_char_count=len(cleaned),
            is_low_text_page=False,
        )
    ]

    return ParsedDocument(
        filename=filename,
        file_type="txt",
        title=Path(filename).stem,
        author=None,
        page_count=1,
        is_scanned_suspected=False,
        ocr_status="not_needed",
        pages=pages,
    )


def parse_document(data: bytes, filename: str) -> ParsedDocument:
    """Parse PDF (via PyMuPDF), DOCX, or TXT bytes into page-aware cleaned text & metadata."""
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext == "pdf":
        parsed = _parse_pdf(data, filename)
    elif ext == "docx":
        parsed = _parse_docx(data, filename)
    elif ext in {"txt", "md"}:
        parsed = _parse_txt(data, filename)
    else:
        raise ValueError(f"Unsupported file format '.{ext}'. Supported formats: PDF, DOCX, TXT.")

    if not parsed.full_text.strip():
        if parsed.is_scanned_suspected:
            raise ValueError(
                f"'{filename}' appears to be a scanned or image-only PDF with no extractable text layer. OCR integration is required for scanned PDFs."
            )
        raise ValueError(f"No extractable text found in '{filename}'.")

    return parsed
