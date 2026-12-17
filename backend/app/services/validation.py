import hashlib
from dataclasses import dataclass
from pathlib import Path

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB


@dataclass(slots=True)
class ValidatedUpload:
    filename: str
    extension: str
    file_type: str
    size_bytes: int
    sha256: str


def validate_upload(filename: str | None, raw_bytes: bytes) -> ValidatedUpload:
    """Validate uploaded filename, extension, size constraints, and compute SHA-256."""
    if not filename or not filename.strip():
        raise ValueError("Missing filename.")

    safe_name = Path(filename).name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file format '{ext or 'unknown'}'. Supported formats: PDF, DOCX, TXT."
        )

    if not raw_bytes:
        raise ValueError("Uploaded file is empty (0 bytes).")

    size_bytes = len(raw_bytes)
    if size_bytes > MAX_UPLOAD_BYTES:
        raise ValueError(
            f"File size ({size_bytes / (1024 * 1024):.1f} MB) exceeds the 25 MB limit."
        )

    file_type = "txt" if ext == ".md" else ext.lstrip(".")
    digest = hashlib.sha256(raw_bytes).hexdigest()

    return ValidatedUpload(
        filename=safe_name,
        extension=ext,
        file_type=file_type,
        size_bytes=size_bytes,
        sha256=digest,
    )
