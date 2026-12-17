import math
import re
from dataclasses import dataclass

from app.services.parser import ParsedDocument


@dataclass(slots=True)
class TextChunk:
    chunk_index: int
    page_number: int
    text: str
    char_start: int
    char_end: int
    token_estimate: int
    chunk_strategy: str


def estimate_tokens(text: str) -> int:
    """Estimate token count (~4 chars/token or subword words) transparently."""
    if not text:
        return 0
    words = len(re.findall(r"\S+", text))
    char_based = math.ceil(len(text) / 4)
    return max(words, char_based)


def _chunk_fixed(
    text: str, page_number: int, chunk_size: int, chunk_overlap: int, start_idx: int
) -> list[TextChunk]:
    chunks: list[TextChunk] = []
    length = len(text)
    start = 0
    idx = start_idx
    while start < length:
        end = min(start + chunk_size, length)
        snippet = text[start:end].strip()
        if snippet:
            chunks.append(
                TextChunk(
                    chunk_index=idx,
                    page_number=page_number,
                    text=snippet,
                    char_start=start,
                    char_end=end,
                    token_estimate=estimate_tokens(snippet),
                    chunk_strategy="fixed",
                )
            )
            idx += 1
        if end >= length:
            break
        start = max(start + 1, end - chunk_overlap)
    return chunks


def _chunk_recursive(
    text: str, page_number: int, chunk_size: int, chunk_overlap: int, start_idx: int
) -> list[TextChunk]:
    chunks: list[TextChunk] = []
    length = len(text)
    start = 0
    idx = start_idx
    separators = ("\n\n", "\n", ". ", "; ", ", ", " ")

    while start < length:
        raw_end = min(start + chunk_size, length)
        end = raw_end
        if raw_end < length:
            window_start = start + int(chunk_size * 0.55)
            for sep in separators:
                pos = text.rfind(sep, window_start, raw_end)
                if pos != -1:
                    end = pos + len(sep)
                    break

        snippet = text[start:end].strip()
        if snippet:
            chunks.append(
                TextChunk(
                    chunk_index=idx,
                    page_number=page_number,
                    text=snippet,
                    char_start=start,
                    char_end=end,
                    token_estimate=estimate_tokens(snippet),
                    chunk_strategy="recursive",
                )
            )
            idx += 1
        if end >= length:
            break
        start = max(start + 1, end - chunk_overlap)
    return chunks


def _lexical_similarity(a: str, b: str) -> float:
    tokens_a = set(re.findall(r"[a-z0-9]{3,}", a.lower()))
    tokens_b = set(re.findall(r"[a-z0-9]{3,}", b.lower()))
    if not tokens_a or not tokens_b:
        return 0.0
    intersection = len(tokens_a & tokens_b)
    union = len(tokens_a | tokens_b)
    return intersection / union if union else 0.0


def _chunk_semantic(
    text: str, page_number: int, chunk_size: int, chunk_overlap: int, start_idx: int
) -> list[TextChunk]:
    """
    Sentence-coherence semantic chunker: groups consecutive sentences while topic
    overlap remains cohesive and total chunk length stays within chunk_size.
    """
    sentences = [m.group(0).strip() for m in re.finditer(r"[^.!?\n]+(?:[.!?]+|\n|$)", text) if m.group(0).strip()]
    if not sentences:
        return []

    chunks: list[TextChunk] = []
    idx = start_idx
    current_group: list[str] = []
    cursor = 0

    for sent in sentences:
        # Handle oversized single sentence cleanly via recursive fallback
        if len(sent) > chunk_size:
            if current_group:
                combined = " ".join(current_group).strip()
                chunks.append(
                    TextChunk(
                        chunk_index=idx,
                        page_number=page_number,
                        text=combined,
                        char_start=cursor,
                        char_end=cursor + len(combined),
                        token_estimate=estimate_tokens(combined),
                        chunk_strategy="semantic",
                    )
                )
                idx += 1
                cursor += len(combined) + 1
                current_group = []

            sub_chunks = _chunk_recursive(sent, page_number, chunk_size, chunk_overlap, idx)
            for sc in sub_chunks:
                sc.chunk_strategy = "semantic"
                chunks.append(sc)
                idx += 1
            cursor += len(sent) + 1
            continue

        candidate = " ".join([*current_group, sent]) if current_group else sent
        topic_shift = (
            len(current_group) >= 2
            and len(candidate) > int(chunk_size * 0.45)
            and _lexical_similarity(current_group[-1], sent) < 0.08
        )

        if current_group and (len(candidate) > chunk_size or topic_shift):
            combined = " ".join(current_group).strip()
            chunks.append(
                TextChunk(
                    chunk_index=idx,
                    page_number=page_number,
                    text=combined,
                    char_start=cursor,
                    char_end=cursor + len(combined),
                    token_estimate=estimate_tokens(combined),
                    chunk_strategy="semantic",
                )
            )
            idx += 1
            cursor += len(combined) + 1
            # Carry trailing sentence for contextual overlap when requested
            if chunk_overlap > 0 and len(current_group[-1]) <= chunk_overlap:
                current_group = [current_group[-1], sent]
            else:
                current_group = [sent]
        else:
            current_group.append(sent)

    if current_group:
        combined = " ".join(current_group).strip()
        chunks.append(
            TextChunk(
                chunk_index=idx,
                page_number=page_number,
                text=combined,
                char_start=cursor,
                char_end=cursor + len(combined),
                token_estimate=estimate_tokens(combined),
                chunk_strategy="semantic",
            )
        )

    return chunks


def chunk_document(
    parsed: ParsedDocument,
    strategy: str = "recursive",
    chunk_size: int = 800,
    chunk_overlap: int = 150,
) -> list[TextChunk]:
    """Split parsed pages into chunks using 'fixed', 'recursive', or 'semantic' strategy."""
    if strategy not in {"fixed", "recursive", "semantic"}:
        raise ValueError(f"Unsupported chunking strategy '{strategy}'.")
    if chunk_size < 100:
        raise ValueError("chunk_size must be at least 100 characters.")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be >= 0 and < chunk_size.")

    all_chunks: list[TextChunk] = []
    next_index = 0

    for page in parsed.pages:
        text = page.cleaned_text
        if not text:
            continue

        if strategy == "fixed":
            page_chunks = _chunk_fixed(text, page.page_number, chunk_size, chunk_overlap, next_index)
        elif strategy == "semantic":
            page_chunks = _chunk_semantic(text, page.page_number, chunk_size, chunk_overlap, next_index)
        else:
            page_chunks = _chunk_recursive(text, page.page_number, chunk_size, chunk_overlap, next_index)

        all_chunks.extend(page_chunks)
        next_index += len(page_chunks)

    return all_chunks
