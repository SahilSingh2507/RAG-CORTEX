import { useEffect, useState } from 'react'
import { CheckCircle2, Database, Layers, Shield } from 'lucide-react'
import type { VectorBackendName, VectorDiagnosticsResponse } from '../types/cortex'
import { apiClient, ApiClientError } from '../services/api'
import {
  ErrorBanner,
  LoadingSkeleton,
  MetricCard,
  SectionHeader,
  StatusBadge,
} from '../components/common/Primitives'

interface VectorIntelligencePageProps {
  backendOnline: boolean
  onRefresh: () => Promise<void>
}

export function VectorIntelligencePage({
  backendOnline,
  onRefresh,
}: VectorIntelligencePageProps) {
  const [diag, setDiag] = useState<VectorDiagnosticsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const loadDiagnostics = async () => {
    if (!backendOnline) return
    setLoading(true)
    setError(null)
    try {
      const res = await apiClient.getVectorDiagnostics()
      setDiag(res)
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to fetch vector diagnostics.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDiagnostics()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendOnline])

  const handleSwitchBackend = async (backend: VectorBackendName) => {
    setSwitching(true)
    setError(null)
    setFeedback(null)
    try {
      const res = await apiClient.switchVectorBackend(backend)
      setDiag(res)
      await onRefresh()
      setFeedback(
        `Switched active vector store to ${res.active_backend} (${res.vector_count} synced vectors).`,
      )
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to switch vector backend.',
      )
    } finally {
      setSwitching(false)
    }
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Index Diagnostics"
        title="Vector Intelligence"
        description="Inspect vector database adapters, active collections, indexed vector counts, dimensionality, similarity metrics, and metadata filtering support."
      />

      {!backendOnline && (
        <ErrorBanner
          title="Backend Offline"
          message="Connect the FastAPI backend to inspect Qdrant and local vector database diagnostics."
          onRetry={() => void onRefresh()}
        />
      )}

      {error && <ErrorBanner title="Vector Diagnostics Error" message={error} />}

      {feedback && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[color:var(--accent-emerald)]/30 bg-[var(--accent-emerald-soft)] p-4 text-sm text-[var(--text-primary)]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
          <span>{feedback}</span>
        </div>
      )}

      {loading && !diag ? (
        <LoadingSkeleton rows={2} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Active Vector DB"
              value={diag ? diag.active_backend : 'OFFLINE'}
              sublabel="Extensible VectorStoreInterface"
              icon={<Database className="h-4 w-4" />}
              accent="cyan"
            />
            <MetricCard
              label="Indexed Documents"
              value={diag ? diag.indexed_documents : 0}
              sublabel="Unique document IDs"
              icon={<Layers className="h-4 w-4" />}
              accent="blue"
            />
            <MetricCard
              label="Vector Count"
              value={diag ? diag.vector_count : 0}
              sublabel="Synced chunk embeddings"
              icon={<Database className="h-4 w-4" />}
              accent="emerald"
            />
            <MetricCard
              label="Similarity Metric"
              value={diag ? diag.similarity_metric.toUpperCase() : 'COSINE'}
              sublabel={diag ? `${diag.dimension} dimensions` : 'L2-normalized inner product'}
              icon={<Shield className="h-4 w-4" />}
              accent="cyan"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="apple-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                    Vector Store Adapter
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Switch cleanly between Qdrant (local persisted) and SQLite+NumPy cosine index.
                  </p>
                </div>
                <StatusBadge
                  tone={diag ? 'online' : 'neutral'}
                  label={diag?.status ?? 'standby'}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    [
                      'qdrant-local',
                      'Qdrant Local',
                      'Disk-persisted Qdrant collections with payload metadata filters.',
                    ],
                    [
                      'sqlite-numpy-cosine',
                      'SQLite + NumPy',
                      'Zero-external-engine exact cosine dot-product index.',
                    ],
                  ] as Array<[VectorBackendName, string, string]>
                ).map(([id, label, desc]) => {
                  const active = diag?.active_backend === id
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!backendOnline || switching || active}
                      onClick={() => void handleSwitchBackend(id)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                      } disabled:opacity-65`}
                    >
                      <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {label}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{desc}</p>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="apple-card rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Collection &amp; Filter Schema
              </h2>
              <div className="space-y-3">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <p className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                    Active Collection Name
                  </p>
                  <p className="mt-1 break-all font-mono-tech text-xs text-[var(--text-primary)]">
                    {diag?.collection_name ?? '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <p className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                    Supported Metadata Filters
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(diag?.metadata_filters ?? ['doc_id', 'file_type', 'min_score']).map((f) => (
                      <span
                        key={f}
                        className="font-mono-tech rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] text-[var(--accent-primary)]"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
