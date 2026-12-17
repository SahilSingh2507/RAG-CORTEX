import re
import unicodedata


def clean_scientific_text(raw: str) -> str:
    """
    Normalize scientific document text:
    - NFKC unicode normalization
    - Strip null bytes & non-printable control characters
    - Repair hyphenated line breaks common in two-column research PDFs
    - Normalize line endings and collapse noisy horizontal/vertical whitespace
    """
    if not raw:
        return ""

    text = unicodedata.normalize("NFKC", raw)
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", text)
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # Join words split across line breaks (e.g., "electro-\nchemical" -> "electrochemical")
    text = re.sub(r"([A-Za-z]{2,})-\n([a-z]{2,})", r"\1\2", text)

    # Collapse horizontal runs of spaces/tabs
    text = re.sub(r"[ \t]+", " ", text)
    # Collapse 3+ newlines to paragraph break
    text = re.sub(r"\n{3,}", "\n\n", text)

    lines = [line.strip() for line in text.split("\n")]
    return "\n".join(lines).strip()
