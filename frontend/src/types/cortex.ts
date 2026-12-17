export type NavRoute =
  | 'dashboard'
  | 'library'
  | 'intelligence'
  | 'embeddings'
  | 'search'
  | 'vectors'
  | 'settings'

export type AudioState = 'idle' | 'playing' | 'blocked' | 'muted' | 'played'

export type ChunkStrategy = 'fixed' | 'recursive' | 'semantic'

export type VectorBackendName = 'qdrant-local' | 'sqlite-numpy-cosine'

export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  embedding_provider: 'local' | 'openai' | 'fallback' | string
  embedding_model: string
  vector_store: string
  openai_configured: boolean
  uptime_seconds: number
}

export interface SystemStats {
  total_documents: number
  processed_documents: number
  total_chunks: number
  total_characters: number
  total_tokens_estimated: number
  embedding_dimension: number
  embedding_provider: string
  embedding_model: string
  vector_store: string
  supported_formats: string[]
  last_indexed_at: string | null
}

export interface DocumentMetadata {
  doc_id: string
  filename: string
  file_type: 'pdf' | 'docx' | 'txt' | string
  file_size_bytes: number
  sha256: string
  page_count: number
  chunk_count: number
  char_count: number
  token_estimate: number
  is_scanned_suspected: boolean
  ocr_status: string
  chunk_strategy: ChunkStrategy | string
  chunk_size: number
  chunk_overlap: number
  title: string
  author: string | null
  created_at: string
  embedding_provider: string
  embedding_model: string
  embedding_dim: number
  status: 'indexed' | 'processing' | 'failed'
  error_message: string | null
}

export interface ProcessingStageInfo {
  stage_order: number
  stage_name: string
  status: 'pending' | 'completed' | 'failed'
  duration_ms: number
  summary: Record<string, string | number | boolean | null>
}

export interface PageInspectionInfo {
  page_number: number
  raw_char_count: number
  cleaned_char_count: number
  is_low_text_page: boolean
  cleaned_text: string
}

export interface ChunkInspectionInfo {
  chunk_id: string
  chunk_index: number
  page_number: number | null
  char_start: number
  char_end: number
  token_estimate: number
  chunk_strategy: string
  text: string
  metadata: Record<string, string | number | boolean | null>
}

export interface DocumentInspectionResponse {
  document: DocumentMetadata
  stages: ProcessingStageInfo[]
  pages: PageInspectionInfo[]
  chunks: ChunkInspectionInfo[]
}

export interface SearchHistoryEntry {
  search_id: string
  query_text: string
  top_k: number
  filters: Record<string, string | number>
  embedding_model: string
  result_count: number
  latency_ms: number
  created_at: string
}

export interface SearchFilter {
  file_type?: string
  doc_id?: string
  min_score?: number
}

export interface EvidenceChunk {
  chunk_id: string
  doc_id: string
  filename: string
  title: string
  file_type: string
  page_number: number | null
  chunk_index: number
  score: number
  text: string
  char_start: number
  char_end: number
  metadata: Record<string, string | number | boolean | null>
}

export interface SearchResponse {
  query: string
  top_k: number
  total_hits: number
  latency_ms: number
  embedding_provider: string
  embedding_model: string
  vector_store: string
  results: EvidenceChunk[]
}

export interface EmbeddingModelEntry {
  provider: 'local' | 'openai' | string
  model_name: string
  label: string
  dimension: number
  notes: string
  available: boolean
}

export interface EmbeddingCatalogResponse {
  active_provider: string
  active_model: string
  active_dimension: number
  models: EmbeddingModelEntry[]
}

export interface EmbeddingProbeResponse {
  provider: string
  model: string
  dimension: number
  token_estimate: number
  l2_norm: number
  latency_ms: number
  vector_preview: number[]
}

export interface EmbeddingExperimentResponse {
  provider: string
  model: string
  dimension: number
  latency_ms: number
  ranked_passages: Array<{
    index: number
    text: string
    cosine_similarity: number
  }>
}

export interface VectorDiagnosticsResponse {
  active_backend: string
  available_backends: string[]
  collection_name: string
  indexed_documents: number
  vector_count: number
  dimension: number
  similarity_metric: string
  metadata_filters: string[]
  status: string
}
