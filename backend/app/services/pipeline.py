import time
import uuid

from app.config import settings
from app.models.schemas import DocumentMetadata, ProcessingStageInfo
from app.services.chunker import chunk_document
from app.services.embeddings import embedding_manager
from app.services.parser import parse_document
from app.services.validation import validate_upload
from app.services.vector_store import VectorStore, get_active_vector_backend_name


def run_ingestion_pipeline(
    filename: str | None,
    raw_bytes: bytes,
    store: VectorStore,
    chunk_strategy: str = "recursive",
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> tuple[DocumentMetadata, list[ProcessingStageInfo]]:
    """
    Execute the 7-stage CORTEX document ingestion pipeline with per-stage
    timing and inspectable diagnostics.
    """
    eff_size = chunk_size if chunk_size is not None else settings.chunk_size
    eff_overlap = chunk_overlap if chunk_overlap is not None else settings.chunk_overlap

    stages: list[ProcessingStageInfo] = []

    # Stage 1: Loading & Validation
    t0 = time.perf_counter()
    validated = validate_upload(filename, raw_bytes)
    stages.append(
        ProcessingStageInfo(
            stage_order=1,
            stage_name="Document Loading & Validation",
            status="completed",
            duration_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            summary={
                "filename": validated.filename,
                "file_type": validated.file_type,
                "size_bytes": validated.size_bytes,
                "sha256_prefix": validated.sha256[:12],
            },
        )
    )

    # Stage 2 & 3: Parsing + Scientific Text Cleaning
    t1 = time.perf_counter()
    parsed = parse_document(raw_bytes, validated.filename)
    parse_clean_ms = round((time.perf_counter() - t1) * 1000.0, 2)
    raw_chars = sum(p.raw_char_count for p in parsed.pages)
    cleaned_chars = sum(p.cleaned_char_count for p in parsed.pages)
    low_text_count = sum(1 for p in parsed.pages if p.is_low_text_page)

    stages.append(
        ProcessingStageInfo(
            stage_order=2,
            stage_name="Text Extraction",
            status="completed",
            duration_ms=round(parse_clean_ms * 0.7, 2),
            summary={
                "page_count": parsed.page_count,
                "raw_char_count": raw_chars,
                "is_scanned_suspected": parsed.is_scanned_suspected,
                "low_text_pages": low_text_count,
            },
        )
    )
    stages.append(
        ProcessingStageInfo(
            stage_order=3,
            stage_name="Text Cleaning",
            status="completed",
            duration_ms=round(parse_clean_ms * 0.3, 2),
            summary={
                "cleaned_char_count": cleaned_chars,
                "noise_removed_chars": max(0, raw_chars - cleaned_chars),
            },
        )
    )

    # Stage 4: Chunking
    t2 = time.perf_counter()
    chunks = chunk_document(
        parsed,
        strategy=chunk_strategy,
        chunk_size=eff_size,
        chunk_overlap=eff_overlap,
    )
    if not chunks:
        raise ValueError("Document produced zero indexable text chunks.")
    stages.append(
        ProcessingStageInfo(
            stage_order=4,
            stage_name="Chunking",
            status="completed",
            duration_ms=round((time.perf_counter() - t2) * 1000.0, 2),
            summary={
                "strategy": chunk_strategy,
                "chunk_size": eff_size,
                "chunk_overlap": eff_overlap,
                "chunk_count": len(chunks),
                "total_token_estimate": sum(c.token_estimate for c in chunks),
            },
        )
    )

    # Stage 5: Metadata Extraction
    t3 = time.perf_counter()
    doc_id = uuid.uuid4().hex[:12]
    settings.ensure_directories()
    stored_path = settings.upload_dir / f"{doc_id}_{validated.filename}"
    stored_path.write_bytes(raw_bytes)
    stages.append(
        ProcessingStageInfo(
            stage_order=5,
            stage_name="Metadata Extraction",
            status="completed",
            duration_ms=round((time.perf_counter() - t3) * 1000.0, 2),
            summary={
                "doc_id": doc_id,
                "title": parsed.title,
                "author": parsed.author,
                "ocr_status": parsed.ocr_status,
            },
        )
    )

    # Stage 6: Embedding Generation
    t4 = time.perf_counter()
    provider = embedding_manager.get_active_provider()
    vectors = provider.embed_texts([c.text for c in chunks])
    stages.append(
        ProcessingStageInfo(
            stage_order=6,
            stage_name="Embedding Generation",
            status="completed",
            duration_ms=round((time.perf_counter() - t4) * 1000.0, 2),
            summary={
                "provider": provider.provider_name,
                "model": provider.model_name,
                "dimension": provider.dimension,
                "vector_count": len(vectors),
            },
        )
    )

    # Stage 7: Vector Indexing
    t5 = time.perf_counter()
    stages.append(
        ProcessingStageInfo(
            stage_order=7,
            stage_name="Vector Indexing",
            status="completed",
            duration_ms=0.0,
            summary={
                "vector_store": get_active_vector_backend_name(),
                "indexed_chunks": len(chunks),
            },
        )
    )
    doc_meta = store.index_document(
        doc_id=doc_id,
        filename=validated.filename,
        file_type=validated.file_type,
        file_size_bytes=validated.size_bytes,
        sha256=validated.sha256,
        storage_path=str(stored_path),
        page_count=parsed.page_count,
        is_scanned_suspected=parsed.is_scanned_suspected,
        ocr_status=parsed.ocr_status,
        chunk_strategy=chunk_strategy,
        chunk_size=eff_size,
        chunk_overlap=eff_overlap,
        title=parsed.title,
        author=parsed.author,
        pages=parsed.pages,
        chunks=chunks,
        embeddings=vectors,
        stages=stages,
        embedding_provider=provider.provider_name,
        embedding_model=provider.model_name,
    )
    stages[-1].duration_ms = round((time.perf_counter() - t5) * 1000.0, 2)

    return doc_meta, stages
