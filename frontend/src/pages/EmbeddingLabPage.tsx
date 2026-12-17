import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, FlaskConical, KeyRound, Play, Sparkles } from 'lucide-react'
import type {
  EmbeddingCatalogResponse,
  EmbeddingExperimentResponse,
  EmbeddingProbeResponse,
} from '../types/cortex'
import { apiClient, ApiClientError } from '../services/api'
import {
  ErrorBanner,
  LoadingSkeleton,
  MetricCard,
  SectionHeader,
  StatusBadge,
} from '../components/common/Primitives'

interface EmbeddingLabPageProps {
  backendOnline: boolean
  onRefresh: () => Promise<void>
}

export function EmbeddingLabPage({ backendOnline, onRefresh }: EmbeddingLabPageProps) {
  const [catalog, setCatalog] = useState<EmbeddingCatalogResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [switchingModel, setSwitchingModel] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const [probeText, setProbeText] = useState(
    'Early thermal runaway warning indicators include electrolyte gas venting and rapid self-heating above 80 C.',
  )
  const [probing, setProbing] = useState(false)
  const [probeResult, setProbeResult] = useState<EmbeddingProbeResponse | null>(null)

  const [expQuery, setExpQuery] = useState('RGB and infrared thermal image fusion')
  const [expPassages, setExpPassages] = useState(
    'RGB and thermal image fusion detects cell surface hotspots early.\nSingle-point thermistors measure only localized external temperature.\nCathode oxygen release accelerates exothermic decomposition.',
  )
  const [experimenting, setExperimenting] = useState(false)
  const [expResult, setExpResult] = useState<EmbeddingExperimentResponse | null>(null)

  const loadCatalog = async () => {
    if (!backendOnline) return
    setLoading(true)
    setError(null)
    try {
      const data = await apiClient.getEmbeddingCatalog()
      setCatalog(data)
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load embedding catalog.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadCatalog()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendOnline])

  const handleSelectModel = async (provider: 'local' | 'openai', modelName: string) => {
    setSwitchingModel(modelName)
    setError(null)
    setFeedback(null)
    try {
      const res = await apiClient.switchEmbeddingConfig(provider, modelName)
      await Promise.all([loadCatalog(), onRefresh()])
      setFeedback(
        `Switched active embedding space to ${res.embedding_model} (${res.embedding_dimension}d) and re-indexed corpus cleanly.`,
      )
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to switch embedding model.',
      )
    } finally {
      setSwitchingModel(null)
    }
  }

  const handleRunProbe = async (e: FormEvent) => {
    e.preventDefault()
    if (!probeText.trim() || !backendOnline) return
    setProbing(true)
    setError(null)
    try {
      const res = await apiClient.probeEmbedding(probeText.trim())
      setProbeResult(res)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Text-to-embedding probe failed.')
    } finally {
      setProbing(false)
    }
  }

  const handleRunExperiment = async (e: FormEvent) => {
    e.preventDefault()
    const passages = expPassages
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (!expQuery.trim() || passages.length === 0 || !backendOnline) return

    setExperimenting(true)
    setError(null)
    try {
      const res = await apiClient.runEmbeddingExperiment(expQuery.trim(), passages)
      setExpResult(res)
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Retrieval experiment failed.',
      )
    } finally {
      setExperimenting(false)
    }
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Representation Workbench"
        title="Embedding Laboratory"
        description="Select OpenAI or open-source BGE/E5 models, inspect vector dimensions, test text-to-embedding vectors, and benchmark cosine similarity within an isolated space."
      />

      {!backendOnline && (
        <ErrorBanner
          title="Backend Offline"
          message="Connect the FastAPI backend to switch embedding models and run vector probes."
          onRetry={() => void onRefresh()}
        />
      )}

      {error && <ErrorBanner title="Embedding Lab Error" message={error} />}

      {feedback && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[color:var(--accent-emerald)]/30 bg-[var(--accent-emerald-soft)] p-4 text-sm text-[var(--text-primary)]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Active Space Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Active Provider"
          value={catalog ? catalog.active_provider.toUpperCase() : 'OFFLINE'}
          sublabel="Consistent query & doc encoder"
          icon={<FlaskConical className="h-4 w-4" />}
          accent="cyan"
        />
        <MetricCard
          label="Active Model"
          value={catalog ? catalog.active_model : '—'}
          sublabel="Vector space isolation enforced"
          icon={<FlaskConical className="h-4 w-4" />}
          accent="blue"
        />
        <MetricCard
          label="Vector Dimensions"
          value={catalog ? `${catalog.active_dimension}d` : '—'}
          sublabel="L2-normalized float32 space"
          icon={<FlaskConical className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      {/* Model Selector Catalog */}
      <section className="apple-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Available Embedding Models
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Incompatible vector spaces are strictly isolated and automatically re-indexed on
              switch.
            </p>
          </div>
          <StatusBadge tone="cyan" label="BGE · E5 · OpenAI" />
        </div>

        {loading && !catalog ? (
          <LoadingSkeleton rows={2} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {(catalog?.models ?? []).map((model) => {
              const isActive = catalog?.active_model === model.model_name
              const isSwitching = switchingModel === model.model_name
              return (
                <div
                  key={model.model_name}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isActive
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                        {model.provider} · {model.dimension}d
                      </span>
                      {!model.available && <KeyRound className="h-3.5 w-3.5 text-[var(--text-muted)]" />}
                    </div>
                    <p className="mt-1.5 font-display text-sm font-semibold text-[var(--text-primary)]">
                      {model.label}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{model.notes}</p>
                  </div>

                  <button
                    type="button"
                    disabled={!backendOnline || !model.available || isActive || Boolean(switchingModel)}
                    onClick={() =>
                      void handleSelectModel(
                        model.provider === 'openai' ? 'openai' : 'local',
                        model.model_name,
                      )
                    }
                    className={`mt-4 w-full rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      isActive
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-interactive)] disabled:cursor-not-allowed disabled:opacity-45'
                    }`}
                  >
                    {isActive
                      ? 'Active Model'
                      : isSwitching
                        ? 'Re-indexing...'
                        : model.available
                          ? 'Activate Model'
                          : 'Set OPENAI_API_KEY'}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Text-to-Embedding Probe & Similarity Experiment */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleRunProbe} className="apple-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Text-to-Embedding Inspector
          </h2>
          <textarea
            rows={3}
            value={probeText}
            onChange={(e) => setProbeText(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            disabled={!backendOnline}
          />
          <button
            type="submit"
            disabled={!backendOnline || probing || !probeText.trim()}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-5 py-2 text-xs font-medium text-white transition hover:bg-[var(--accent-primary-hover)] disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5" />
            {probing ? 'Encoding...' : 'Generate Embedding'}
          </button>

          {probeResult && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <div className="flex flex-wrap gap-3 font-mono-tech text-[11px] text-[var(--text-secondary)]">
                <span>Dim: {probeResult.dimension}</span>
                <span>Tokens: ~{probeResult.token_estimate}</span>
                <span>L2 Norm: {probeResult.l2_norm}</span>
                <span>{probeResult.latency_ms} ms</span>
              </div>
              {/* 16-Dimension Vector Signature Visual */}
              <div className="flex h-14 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3">
                {probeResult.vector_preview.map((val, idx) => {
                  const pct = Math.min(100, Math.max(14, Math.round(Math.abs(val) * 650)))
                  return (
                    <div
                      key={idx}
                      title={`d${idx}: ${val}`}
                      className="flex flex-1 flex-col items-center justify-center h-full"
                    >
                      <div
                        className="w-full rounded-sm transition-all"
                        style={{
                          height: `${pct}%`,
                          backgroundColor:
                            val >= 0 ? 'var(--accent-primary)' : 'var(--accent-rose)',
                          opacity: 0.85,
                        }}
                      />
                    </div>
                  )
                })}
              </div>
              <p className="font-mono-tech text-[11px] leading-relaxed text-[var(--accent-primary)]">
                [{probeResult.vector_preview.join(', ')}, ...]
              </p>
            </div>
          )}
        </form>

        <form onSubmit={handleRunExperiment} className="apple-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Isolated Similarity Experiment
          </h2>
          <input
            type="text"
            value={expQuery}
            onChange={(e) => setExpQuery(e.target.value)}
            placeholder="Experiment query..."
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            disabled={!backendOnline}
          />
          <textarea
            rows={3}
            value={expPassages}
            onChange={(e) => setExpPassages(e.target.value)}
            placeholder="One candidate passage per line..."
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            disabled={!backendOnline}
          />
          <button
            type="submit"
            disabled={!backendOnline || experimenting || !expQuery.trim()}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)] disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            {experimenting ? 'Scoring...' : 'Rank Passages'}
          </button>

          {expResult && (
            <div className="space-y-2">
              {expResult.ranked_passages.map((item, idx) => (
                <div
                  key={item.index}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                >
                  <p className="text-[var(--text-primary)]">
                    <span className="font-mono-tech mr-2 text-[var(--accent-primary)]">
                      #{idx + 1}
                    </span>
                    {item.text}
                  </p>
                  <span className="font-mono-tech shrink-0 text-[var(--accent-emerald)]">
                    {item.cosine_similarity.toFixed(4)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
