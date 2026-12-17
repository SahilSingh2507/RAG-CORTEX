import time
from pathlib import Path

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.config import settings
from app.models.schemas import (
    ChunkStrategy,
    DeleteDocumentResponse,
    DocumentInspectionResponse,
    DocumentListResponse,
    EmbeddingCatalogResponse,
    EmbeddingConfigRequest,
    EmbeddingConfigResponse,
    EmbeddingExperimentRequest,
    EmbeddingExperimentResponse,
    EmbeddingExperimentResult,
    EmbeddingModelEntry,
    EmbeddingProbeRequest,
    EmbeddingProbeResponse,
    HealthResponse,
    SearchRequest,
    SearchResponse,
    SystemStats,
    UploadDocumentResponse,
    VectorBackendConfigRequest,
    VectorDiagnosticsResponse,
)
from app.services.chunker import estimate_tokens
from app.services.embeddings import embedding_manager
from app.services.pipeline import run_ingestion_pipeline
from app.services.vector_backends import sanitize_collection_name
from app.services.vector_store import (
    VectorStore,
    get_active_vector_backend_name,
    set_active_vector_backend_name,
)

START_TIME = time.monotonic()

router = APIRouter(prefix="/api", tags=["cortex"])


def get_vector_store() -> VectorStore:
    settings.ensure_directories()
    return VectorStore(settings.vector_db_dir / "cortex.sqlite3")


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    provider = embedding_manager.get_active_provider()
    return HealthResponse(
        status="ok",
        embedding_provider=provider.provider_name,
        embedding_model=provider.model_name,
        vector_store=get_active_vector_backend_name(),
        openai_configured=embedding_manager.openai_configured,
        uptime_seconds=round(time.monotonic() - START_TIME, 2),
    )


@router.get("/stats", response_model=SystemStats)
def get_system_stats() -> SystemStats:
    provider = embedding_manager.get_active_provider()
    store = get_vector_store()
    raw = store.get_stats()
    return SystemStats(
        total_documents=int(raw["total_documents"]),
        processed_documents=int(raw["processed_documents"]),
        total_chunks=int(raw["total_chunks"]),
        total_characters=int(raw["total_characters"]),
        total_tokens_estimated=int(raw["total_tokens_estimated"]),
        embedding_dimension=provider.dimension,
        embedding_provider=provider.provider_name,
        embedding_model=provider.model_name,
        vector_store=get_active_vector_backend_name(),
        last_indexed_at=raw["last_indexed_at"],
    )


@router.get("/documents", response_model=DocumentListResponse)
def list_documents() -> DocumentListResponse:
    store = get_vector_store()
    return DocumentListResponse(documents=store.list_documents())


@router.post("/documents/upload", response_model=UploadDocumentResponse)
async def upload_document(
    file: UploadFile = File(...),
    chunk_strategy: ChunkStrategy = Form("recursive"),
    chunk_size: int = Form(800),
    chunk_overlap: int = Form(150),
) -> UploadDocumentResponse:
    raw_bytes = await file.read()
    store = get_vector_store()

    try:
        doc_meta, stages = run_ingestion_pipeline(
            filename=file.filename,
            raw_bytes=raw_bytes,
            store=store,
            chunk_strategy=chunk_strategy,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )
    except ValueError as exc:
        msg = str(exc)
        status_code = (
            400
            if ("Unsupported" in msg or "Missing" in msg or "empty" in msg or "limit" in msg)
            else 422
        )
        raise HTTPException(status_code=status_code, detail=msg) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Document processing error: {exc}") from exc

    return UploadDocumentResponse(
        document=doc_meta,
        stages=stages,
        message=f"Indexed '{doc_meta.filename}' ({chunk_strategy}) into {doc_meta.chunk_count} chunks.",
    )


@router.get("/documents/{doc_id}/inspect", response_model=DocumentInspectionResponse)
def inspect_document(doc_id: str) -> DocumentInspectionResponse:
    store = get_vector_store()
    inspection = store.get_document_inspection(doc_id)
    if not inspection:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
    return inspection


@router.get("/documents/{doc_id}/file")
def view_document_file(doc_id: str) -> FileResponse:
    store = get_vector_store()
    info = store.get_document_storage_info(doc_id)
    if not info:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

    filename, file_type, storage_path_str = info
    file_path = Path(storage_path_str)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Stored original document file is missing.")

    media_types = {
        "pdf": "application/pdf",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "txt": "text/plain; charset=utf-8",
    }
    return FileResponse(
        path=file_path,
        media_type=media_types.get(file_type, "application/octet-stream"),
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )


@router.delete("/documents/{doc_id}", response_model=DeleteDocumentResponse)
def delete_document(doc_id: str) -> DeleteDocumentResponse:
    store = get_vector_store()
    deleted = store.delete_document(doc_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

    if settings.upload_dir.exists():
        for candidate in settings.upload_dir.glob(f"{doc_id}_*"):
            candidate.unlink(missing_ok=True)

    return DeleteDocumentResponse(deleted=True, doc_id=doc_id)


@router.post("/search", response_model=SearchResponse)
def search_evidence(payload: SearchRequest) -> SearchResponse:
    started = time.perf_counter()
    query_text = payload.query.strip()
    if not query_text:
        raise HTTPException(status_code=400, detail="Search query cannot be empty.")

    provider = embedding_manager.get_active_provider()
    query_vec = provider.embed_query(query_text)

    store = get_vector_store()
    hits = store.search(
        query_vector=query_vec,
        model_name=provider.model_name,
        top_k=payload.top_k,
        file_type=payload.filters.file_type,
        doc_id=payload.filters.doc_id,
        min_score=payload.filters.min_score,
    )
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

    store.record_search(
        query_text=query_text,
        top_k=payload.top_k,
        filters=payload.filters.model_dump(exclude_none=True),
        embedding_model=provider.model_name,
        result_count=len(hits),
        latency_ms=latency_ms,
    )

    return SearchResponse(
        query=query_text,
        top_k=payload.top_k,
        total_hits=len(hits),
        latency_ms=latency_ms,
        embedding_provider=provider.provider_name,
        embedding_model=provider.model_name,
        vector_store=get_active_vector_backend_name(),
        results=hits,
    )


@router.get("/search/history")
def get_search_history(limit: int = 12) -> dict:
    store = get_vector_store()
    return {"history": store.list_search_history(limit=min(50, max(1, limit)))}


@router.get("/embeddings/models", response_model=EmbeddingCatalogResponse)
def get_embedding_catalog() -> EmbeddingCatalogResponse:
    provider = embedding_manager.get_active_provider()
    models = [EmbeddingModelEntry(**entry) for entry in embedding_manager.get_catalog()]
    return EmbeddingCatalogResponse(
        active_provider=provider.provider_name,
        active_model=provider.model_name,
        active_dimension=provider.dimension,
        models=models,
    )


@router.post("/embeddings/probe", response_model=EmbeddingProbeResponse)
def probe_text_embedding(payload: EmbeddingProbeRequest) -> EmbeddingProbeResponse:
    started = time.perf_counter()
    provider = embedding_manager.get_active_provider()
    vec = provider.embed_query(payload.text.strip())
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return EmbeddingProbeResponse(
        provider=provider.provider_name,
        model=provider.model_name,
        dimension=int(vec.shape[0]),
        token_estimate=estimate_tokens(payload.text),
        l2_norm=round(float(np.linalg.norm(vec)), 6),
        latency_ms=latency_ms,
        vector_preview=[round(float(v), 5) for v in vec[:16]],
    )


@router.post("/embeddings/experiment", response_model=EmbeddingExperimentResponse)
def run_embedding_experiment(payload: EmbeddingExperimentRequest) -> EmbeddingExperimentResponse:
    started = time.perf_counter()
    provider = embedding_manager.get_active_provider()
    q_vec = provider.embed_query(payload.query.strip())
    p_vecs = provider.embed_texts([p.strip() for p in payload.passages])
    scores = p_vecs @ q_vec

    ranked = sorted(
        [
            EmbeddingExperimentResult(
                index=idx,
                text=text,
                cosine_similarity=round(max(-1.0, min(1.0, float(score))), 4),
            )
            for idx, (text, score) in enumerate(zip(payload.passages, scores))
        ],
        key=lambda item: item.cosine_similarity,
        reverse=True,
    )
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

    return EmbeddingExperimentResponse(
        provider=provider.provider_name,
        model=provider.model_name,
        dimension=provider.dimension,
        latency_ms=latency_ms,
        ranked_passages=ranked,
    )


@router.post("/config/embedding", response_model=EmbeddingConfigResponse)
def switch_embedding_provider(payload: EmbeddingConfigRequest) -> EmbeddingConfigResponse:
    try:
        provider = embedding_manager.switch_provider(payload.provider, payload.model_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    store = get_vector_store()
    grouped = store.get_all_chunk_texts_by_doc()
    for doc_id, chunk_items in grouped.items():
        texts = [item["text"] for item in chunk_items]
        vectors = provider.embed_texts(texts)
        store.update_chunk_embeddings(
            doc_id=doc_id,
            chunk_vectors=[
                (item["chunk_id"], vec, item["metadata"])
                for item, vec in zip(chunk_items, vectors)
            ],
            embedding_provider=provider.provider_name,
            embedding_model=provider.model_name,
        )

    return EmbeddingConfigResponse(
        embedding_provider=provider.provider_name,
        embedding_model=provider.model_name,
        embedding_dimension=provider.dimension,
    )


@router.get("/vectors/diagnostics", response_model=VectorDiagnosticsResponse)
def get_vector_diagnostics() -> VectorDiagnosticsResponse:
    provider = embedding_manager.get_active_provider()
    store = get_vector_store()
    backend = store.get_vector_backend()
    collection = sanitize_collection_name(provider.model_name, provider.dimension)
    info = backend.collection_stats(collection, provider.dimension)
    stats = store.get_stats()

    return VectorDiagnosticsResponse(
        active_backend=info["backend"],
        available_backends=["qdrant-local", "sqlite-numpy-cosine"],
        collection_name=info["collection_name"],
        indexed_documents=int(stats["total_documents"]),
        vector_count=int(info["vector_count"]),
        dimension=int(info["dimension"]),
        similarity_metric="cosine",
        metadata_filters=["doc_id", "file_type", "min_score"],
        status=info["status"],
    )


@router.post("/config/vector-backend", response_model=VectorDiagnosticsResponse)
def switch_vector_backend(payload: VectorBackendConfigRequest) -> VectorDiagnosticsResponse:
    set_active_vector_backend_name(payload.backend)
    provider = embedding_manager.get_active_provider()
    store = get_vector_store()
    store.sync_all_to_backend(payload.backend, provider.model_name, provider.dimension)
    return get_vector_diagnostics()
