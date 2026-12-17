import type {
  ChunkStrategy,
  DocumentInspectionResponse,
  DocumentMetadata,
  EmbeddingCatalogResponse,
  EmbeddingExperimentResponse,
  EmbeddingProbeResponse,
  HealthResponse,
  ProcessingStageInfo,
  SearchFilter,
  SearchHistoryEntry,
  SearchResponse,
  SystemStats,
  VectorBackendName,
  VectorDiagnosticsResponse,
} from '../types/cortex'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || ''
const DEV_DIRECT_FALLBACK = 'http://127.0.0.1:8000'

export class ApiClientError extends Error {
  public readonly status: number
  public readonly detail: string

  constructor(message: string, status = 0, detail = '') {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.detail = detail
  }
}

async function fetchWithDevFallback(path: string, init?: RequestInit): Promise<Response> {
  const url = `${API_BASE}${path}`
  const headers = {
    ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...init?.headers,
  }

  let response: Response
  try {
    response = await fetch(url, { ...init, headers })
  } catch (err) {
    // In local dev browser, retry directly against port 8000 if Vite proxy fails
    if (!API_BASE && import.meta.env.DEV && import.meta.env.MODE !== 'test') {
      try {
        return await fetch(`${DEV_DIRECT_FALLBACK}${path}`, { ...init, headers })
      } catch {
        // fall through to throw network error
      }
    }
    throw new ApiClientError(
      'Unable to reach CORTEX backend service.',
      0,
      err instanceof Error ? err.message : 'Network error',
    )
  }

  // If Vite proxy returns 500/502/504 in dev, retry directly against FastAPI on 127.0.0.1:8000
  if (
    !API_BASE &&
    import.meta.env.DEV &&
    import.meta.env.MODE !== 'test' &&
    response.status >= 500
  ) {
    try {
      const directResp = await fetch(`${DEV_DIRECT_FALLBACK}${path}`, { ...init, headers })
      if (directResp.ok) {
        return directResp
      }
    } catch {
      // keep original response
    }
  }

  return response
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetchWithDevFallback(path, init)

  if (!response.ok) {
    let detail = response.statusText
    try {
      const payload = (await response.json()) as { detail?: string; message?: string }
      detail = payload.detail || payload.message || detail
    } catch {
      // preserve statusText
    }
    throw new ApiClientError(detail || `HTTP ${response.status}`, response.status, detail)
  }

  return (await response.json()) as T
}

export interface UploadOptions {
  chunkStrategy?: ChunkStrategy
  chunkSize?: number
  chunkOverlap?: number
}

export const apiClient = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),
  getStats: () => requestJson<SystemStats>('/api/stats'),
  listDocuments: () => requestJson<{ documents: DocumentMetadata[] }>('/api/documents'),
  uploadDocument: (file: File, options?: UploadOptions) => {
    const formData = new FormData()
    formData.append('file', file)
    if (options?.chunkStrategy) formData.append('chunk_strategy', options.chunkStrategy)
    if (options?.chunkSize !== undefined) formData.append('chunk_size', String(options.chunkSize))
    if (options?.chunkOverlap !== undefined) {
      formData.append('chunk_overlap', String(options.chunkOverlap))
    }
    return requestJson<{
      document: DocumentMetadata
      stages: ProcessingStageInfo[]
      message: string
    }>('/api/documents/upload', {
      method: 'POST',
      body: formData,
    })
  },
  inspectDocument: (docId: string) =>
    requestJson<DocumentInspectionResponse>(
      `/api/documents/${encodeURIComponent(docId)}/inspect`,
    ),
  getDocumentFileUrl: (docId: string) =>
    `${API_BASE || (import.meta.env.DEV ? DEV_DIRECT_FALLBACK : '')}/api/documents/${encodeURIComponent(docId)}/file`,
  deleteDocument: (docId: string) =>
    requestJson<{ deleted: boolean; doc_id: string }>(
      `/api/documents/${encodeURIComponent(docId)}`,
      {
        method: 'DELETE',
      },
    ),
  searchEvidence: (query: string, topK: number, filters?: SearchFilter) =>
    requestJson<SearchResponse>('/api/search', {
      method: 'POST',
      body: JSON.stringify({
        query,
        top_k: topK,
        filters: filters || {},
      }),
    }),
  getSearchHistory: (limit = 10) =>
    requestJson<{ history: SearchHistoryEntry[] }>(`/api/search/history?limit=${limit}`),
  getEmbeddingCatalog: () =>
    requestJson<EmbeddingCatalogResponse>('/api/embeddings/models'),
  probeEmbedding: (text: string) =>
    requestJson<EmbeddingProbeResponse>('/api/embeddings/probe', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  runEmbeddingExperiment: (query: string, passages: string[]) =>
    requestJson<EmbeddingExperimentResponse>('/api/embeddings/experiment', {
      method: 'POST',
      body: JSON.stringify({ query, passages }),
    }),
  switchEmbeddingConfig: (provider: 'local' | 'openai', modelName?: string) =>
    requestJson<{
      embedding_provider: string
      embedding_model: string
      embedding_dimension: number
    }>('/api/config/embedding', {
      method: 'POST',
      body: JSON.stringify({ provider, model_name: modelName }),
    }),
  getVectorDiagnostics: () =>
    requestJson<VectorDiagnosticsResponse>('/api/vectors/diagnostics'),
  switchVectorBackend: (backend: VectorBackendName) =>
    requestJson<VectorDiagnosticsResponse>('/api/config/vector-backend', {
      method: 'POST',
      body: JSON.stringify({ backend }),
    }),
}
