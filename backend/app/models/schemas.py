from typing import Any, Literal
from pydantic import BaseModel, Field

ChunkStrategy = Literal["fixed", "recursive", "semantic"]
VectorBackendName = Literal["qdrant-local", "sqlite-numpy-cosine"]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str = "cortex-battery-safety"
    version: str = "0.3.0"
    embedding_provider: str
    embedding_model: str
    vector_store: str = "qdrant-local"
    openai_configured: bool
    uptime_seconds: float


class SystemStats(BaseModel):
    total_documents: int
    processed_documents: int
    total_chunks: int
    total_characters: int
    total_tokens_estimated: int
    embedding_dimension: int
    embedding_provider: str
    embedding_model: str
    vector_store: str = "qdrant-local"
    supported_formats: list[str] = Field(default_factory=lambda: ["pdf", "docx", "txt"])
    last_indexed_at: str | None = None


class DocumentMetadata(BaseModel):
    doc_id: str
    filename: str
    file_type: str
    file_size_bytes: int
    sha256: str = ""
    page_count: int
    chunk_count: int
    char_count: int
    token_estimate: int = 0
    is_scanned_suspected: bool = False
    ocr_status: str = "not_needed"
    chunk_strategy: str = "recursive"
    chunk_size: int = 800
    chunk_overlap: int = 150
    title: str
    author: str | None = None
    created_at: str
    embedding_provider: str
    embedding_model: str
    embedding_dim: int = 384
    status: Literal["indexed", "processing", "failed"] = "indexed"
    error_message: str | None = None


class ProcessingStageInfo(BaseModel):
    stage_order: int
    stage_name: str
    status: Literal["pending", "completed", "failed"]
    duration_ms: float
    summary: dict[str, Any] = Field(default_factory=dict)


class PageInspectionInfo(BaseModel):
    page_number: int
    raw_char_count: int
    cleaned_char_count: int
    is_low_text_page: bool
    cleaned_text: str


class ChunkInspectionInfo(BaseModel):
    chunk_id: str
    chunk_index: int
    page_number: int | None
    char_start: int
    char_end: int
    token_estimate: int
    chunk_strategy: str
    text: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class DocumentInspectionResponse(BaseModel):
    document: DocumentMetadata
    stages: list[ProcessingStageInfo]
    pages: list[PageInspectionInfo]
    chunks: list[ChunkInspectionInfo]


class DocumentListResponse(BaseModel):
    documents: list[DocumentMetadata]


class UploadDocumentResponse(BaseModel):
    document: DocumentMetadata
    stages: list[ProcessingStageInfo]
    message: str


class DeleteDocumentResponse(BaseModel):
    deleted: bool
    doc_id: str


class SearchFilter(BaseModel):
    file_type: str | None = None
    doc_id: str | None = None
    min_score: float | None = Field(default=None, ge=0.0, le=1.0)


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=50)
    filters: SearchFilter = Field(default_factory=SearchFilter)


class EvidenceChunk(BaseModel):
    chunk_id: str
    doc_id: str
    filename: str
    title: str
    file_type: str
    page_number: int | None
    chunk_index: int
    score: float
    text: str
    char_start: int
    char_end: int
    metadata: dict[str, Any] = Field(default_factory=dict)


class SearchResponse(BaseModel):
    query: str
    top_k: int
    total_hits: int
    latency_ms: float
    embedding_provider: str
    embedding_model: str
    vector_store: str = "qdrant-local"
    results: list[EvidenceChunk]


class EmbeddingConfigRequest(BaseModel):
    provider: Literal["local", "openai"]
    model_name: str | None = None


class EmbeddingConfigResponse(BaseModel):
    embedding_provider: str
    embedding_model: str
    embedding_dimension: int


class EmbeddingModelEntry(BaseModel):
    provider: str
    model_name: str
    label: str
    dimension: int
    notes: str
    available: bool


class EmbeddingCatalogResponse(BaseModel):
    active_provider: str
    active_model: str
    active_dimension: int
    models: list[EmbeddingModelEntry]


class EmbeddingProbeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class EmbeddingProbeResponse(BaseModel):
    provider: str
    model: str
    dimension: int
    token_estimate: int
    l2_norm: float
    latency_ms: float
    vector_preview: list[float]


class EmbeddingExperimentRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    passages: list[str] = Field(min_length=1, max_length=10)


class EmbeddingExperimentResult(BaseModel):
    index: int
    text: str
    cosine_similarity: float


class EmbeddingExperimentResponse(BaseModel):
    provider: str
    model: str
    dimension: int
    latency_ms: float
    ranked_passages: list[EmbeddingExperimentResult]


class VectorDiagnosticsResponse(BaseModel):
    active_backend: str
    available_backends: list[str]
    collection_name: str
    indexed_documents: int
    vector_count: int
    dimension: int
    similarity_metric: str = "cosine"
    metadata_filters: list[str]
    status: str


class VectorBackendConfigRequest(BaseModel):
    backend: VectorBackendName
