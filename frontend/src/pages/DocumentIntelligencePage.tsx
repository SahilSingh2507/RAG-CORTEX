import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Cpu, FileText, Layers, Search } from 'lucide-react'
import type { DocumentInspectionResponse, DocumentMetadata, NavRoute } from '../types/cortex'
import { apiClient, ApiClientError } from '../services/api'
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SectionHeader,
  StatusBadge,
} from '../components/common/Primitives'

interface DocumentIntelligencePageProps {
  documents: DocumentMetadata[]
  selectedDocId: string | null
  onSelectDocId: (docId: string) => void
  backendOnline: boolean
  onNavigate: (route: NavRoute) => void
}

type InspectorTab = 'chunks' | 'pages' | 'metadata'

export function DocumentIntelligencePage({
  documents,
  selectedDocId,
  onSelectDocId,
  backendOnline,
  onNavigate,
}: DocumentIntelligencePageProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('chunks')
  const [chunkFilter, setChunkFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inspection, setInspection] = useState<DocumentInspectionResponse | null>(null)

  const effectiveDocId = selectedDocId ?? documents[0]?.doc_id ?? null

  useEffect(() => {
    if (!effectiveDocId || !backendOnline) {
      setInspection(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    apiClient
      .inspectDocument(effectiveDocId)
      .then((data) => {
        if (!cancelled) setInspection(data)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiClientError ? err.message : 'Unable to load document inspection.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [effectiveDocId, backendOnline])

  const filteredChunks = useMemo(() => {
    if (!inspection) return []
    const q = chunkFilter.trim().toLowerCase()
    if (!q) return inspection.chunks
    return inspection.chunks.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        c.chunk_id.toLowerCase().includes(q) ||
        String(c.page_number ?? '').includes(q),
    )
  }, [inspection, chunkFilter])

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Pipeline Transparency"
        title="Document Intelligence"
        description="Inspect the 7 internal processing stages, raw vs. cleaned page text, chunk boundaries, token estimates, and extracted document metadata."
        actions={
          documents.length > 0 && (
            <select
              value={effectiveDocId ?? ''}
              onChange={(e) => onSelectDocId(e.target.value)}
              aria-label="Select document to inspect"
              className="rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {documents.map((doc) => (
                <option key={doc.doc_id} value={doc.doc_id}>
                  {doc.filename} ({doc.chunk_count} chunks)
                </option>
              ))}
            </select>
          )
        }
      />

      {error && <ErrorBanner title="Inspection Error" message={error} />}

      {documents.length === 0 ? (
        <EmptyState
          icon={<Cpu className="h-5 w-5" />}
          title="No Documents Available to Inspect"
          description="Upload a battery safety research paper in Research Library to inspect its 7 processing stages, cleaned text, and generated chunks."
          action={
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-5 py-2 text-xs font-medium text-white transition hover:bg-[var(--accent-primary-hover)]"
            >
              Open Research Library
            </button>
          }
        />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : inspection ? (
        <>
          <section className="apple-card rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  7-Stage Ingestion Pipeline
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Execution timings for{' '}
                  <span className="font-mono-tech font-medium text-[var(--text-primary)]">
                    {inspection.document.filename}
                  </span>
                </p>
              </div>
              <StatusBadge
                tone="cyan"
                label={`${inspection.document.chunk_strategy} · ${inspection.document.chunk_count} chunks`}
              />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {inspection.stages.map((stage) => (
                <div
                  key={stage.stage_order}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] font-medium text-[var(--accent-primary)]">
                        STAGE 0{stage.stage_order}
                      </span>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                    </div>
                    <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                      {stage.stage_name}
                    </p>
                  </div>
                  <p className="mt-3 font-mono-tech text-[11px] text-[var(--text-muted)]">
                    {stage.duration_ms.toFixed(2)} ms
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="apple-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['chunks', `Chunks (${inspection.chunks.length})`],
                    ['pages', `Pages (${inspection.pages.length})`],
                    ['metadata', 'Extracted Metadata'],
                  ] as Array<[InspectorTab, string]>
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-medium transition ${
                      activeTab === tabId
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {activeTab === 'chunks' && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={chunkFilter}
                    onChange={(e) => setChunkFilter(e.target.value)}
                    placeholder="Filter chunks..."
                    className="rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-1.5 pr-3.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {activeTab === 'chunks' && (
              <div className="space-y-3">
                {filteredChunks.map((chunk) => (
                  <div
                    key={chunk.chunk_id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5 font-mono-tech text-[11px] text-[var(--text-secondary)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)]">
                          <Layers className="h-3 w-3" /> {chunk.chunk_id}
                        </span>
                        {chunk.page_number !== null && (
                          <span className="rounded-full bg-[var(--accent-primary-soft)] px-2 py-0.5 text-[var(--accent-primary)]">
                            Page {chunk.page_number}
                          </span>
                        )}
                        <span>
                          Chars {chunk.char_start}–{chunk.char_end}
                        </span>
                      </div>
                      <span>
                        ~{chunk.token_estimate} tokens · {chunk.chunk_strategy}
                      </span>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
                      {chunk.text}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'pages' && (
              <div className="space-y-3">
                {inspection.pages.map((page) => (
                  <div
                    key={page.page_number}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <span className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-medium text-[var(--accent-primary)]">
                        <FileText className="h-3.5 w-3.5" /> Page {page.page_number}
                      </span>
                      <div className="flex items-center gap-3 font-mono-tech text-[11px] text-[var(--text-secondary)]">
                        <span>Raw: {page.raw_char_count} chars</span>
                        <span>Cleaned: {page.cleaned_char_count} chars</span>
                        {page.is_low_text_page && (
                          <StatusBadge tone="amber" label="Low Text / Scanned" />
                        )}
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
                      {page.cleaned_text || 'No extractable text on this page.'}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'metadata' && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ['Document ID', inspection.document.doc_id],
                    ['Title', inspection.document.title],
                    ['Author', inspection.document.author ?? 'Not specified'],
                    ['File Format', inspection.document.file_type.toUpperCase()],
                    ['SHA-256', inspection.document.sha256 || '—'],
                    [
                      'Chunk Strategy',
                      `${inspection.document.chunk_strategy} (${inspection.document.chunk_size}/${inspection.document.chunk_overlap})`,
                    ],
                    ['Scanned Suspected', inspection.document.is_scanned_suspected ? 'Yes' : 'No'],
                    ['OCR Status', inspection.document.ocr_status],
                    [
                      'Embedding Model',
                      `${inspection.document.embedding_model} (${inspection.document.embedding_dim}d)`,
                    ],
                  ] as Array<[string, string]>
                ).map(([key, val]) => (
                  <div
                    key={key}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
                  >
                    <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      {key}
                    </p>
                    <p className="mt-1 break-all font-mono-tech text-xs text-[var(--text-primary)]">
                      {val}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
