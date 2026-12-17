import { useEffect, useState, type FormEvent } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileSearch,
  Filter,
  History,
  Search,
  Sparkles,
} from 'lucide-react'
import type {
  DocumentMetadata,
  EvidenceChunk,
  SearchHistoryEntry,
  SearchResponse,
} from '../types/cortex'
import { apiClient, ApiClientError } from '../services/api'
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SectionHeader,
  StatusBadge,
} from '../components/common/Primitives'

interface EvidenceSearchPageProps {
  documents: DocumentMetadata[]
  searchHistory: SearchHistoryEntry[]
  initialQuery?: string | null
  onClearInitialQuery: () => void
  backendOnline: boolean
  onRetryProbe: () => void
  onQueryExecuted: () => void
  onOpenEvidenceSource: (hit: EvidenceChunk) => void
}

const EXAMPLE_RESEARCH_QUERIES = [
  'What are the early warning indicators of lithium-ion battery thermal runaway?',
  'Which research papers discuss temperature-based battery monitoring?',
  'What are the limitations of existing battery safety monitoring approaches?',
  'Which studies investigate RGB and thermal image fusion?',
]

export function EvidenceSearchPage({
  documents,
  searchHistory,
  initialQuery,
  onClearInitialQuery,
  backendOnline,
  onRetryProbe,
  onQueryExecuted,
  onOpenEvidenceSource,
}: EvidenceSearchPageProps) {
  const [query, setQuery] = useState('')
  const [topK, setTopK] = useState(5)
  const [fileTypeFilter, setFileTypeFilter] = useState('')
  const [docIdFilter, setDocIdFilter] = useState('')
  const [searching, setSearching] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [response, setResponse] = useState<SearchResponse | null>(null)

  const runSearch = async (searchText: string) => {
    if (!searchText.trim() || !backendOnline) return
    setSearching(true)
    setError(null)
    try {
      const res = await apiClient.searchEvidence(searchText.trim(), topK, {
        ...(fileTypeFilter ? { file_type: fileTypeFilter } : {}),
        ...(docIdFilter ? { doc_id: docIdFilter } : {}),
      })
      setResponse(res)
      onQueryExecuted()
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Evidence search failed. Verify backend connectivity.',
      )
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery)
      if (backendOnline) {
        void runSearch(initialQuery)
      }
      onClearInitialQuery()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void runSearch(query)
  }

  const handleCopyCitation = async (
    chunkId: string,
    filename: string,
    pageNumber: number | null,
    text: string,
  ) => {
    const pagePart = pageNumber !== null ? `, p.${pageNumber}` : ''
    try {
      await navigator.clipboard.writeText(`[${filename}${pagePart} | ${chunkId}] "${text}"`)
      setCopiedId(chunkId)
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === chunkId ? null : prev))
      }, 1800)
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Source-Grounded Retrieval"
        title="Evidence Search"
        description="Search uploaded battery safety papers in natural language. Every result links back to its source file, page number, chunk ID, and Cosine Similarity score."
      />

      {!backendOnline && (
        <ErrorBanner
          title="Backend Offline"
          message="Connect the FastAPI backend on port 8000 to run natural-language evidence retrieval."
          onRetry={onRetryProbe}
        />
      )}

      <form onSubmit={handleSubmit} className="apple-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask a battery safety research question..."
              className="w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-3 pr-4 pl-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              disabled={!backendOnline}
            />
          </div>

          <button
            type="submit"
            disabled={!backendOnline || searching || !query.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--accent-primary)] px-6 py-3 text-sm font-medium text-white transition hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            {searching ? 'Searching...' : 'Retrieve Evidence'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_RESEARCH_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setQuery(sample)}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-left text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              <Filter className="h-3 w-3" /> Top-K Passages
            </span>
            <select
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {[3, 5, 8, 10, 15].map((k) => (
                <option key={k} value={k}>
                  Top {k} Chunks
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="font-mono-tech block text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              File Format
            </span>
            <select
              value={fileTypeFilter}
              onChange={(e) => setFileTypeFilter(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="">All Formats</option>
              <option value="pdf">PDF Only</option>
              <option value="docx">DOCX Only</option>
              <option value="txt">TXT Only</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="font-mono-tech block text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Document Filter
            </span>
            <select
              value={docIdFilter}
              onChange={(e) => setDocIdFilter(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="">All Research Papers</option>
              {documents.map((doc) => (
                <option key={doc.doc_id} value={doc.doc_id}>
                  {doc.filename}
                </option>
              ))}
            </select>
          </label>
        </div>

        {searchHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
              <History className="h-3 w-3" /> Recent:
            </span>
            {searchHistory.slice(0, 4).map((item) => (
              <button
                key={item.search_id}
                type="button"
                onClick={() => {
                  setQuery(item.query_text)
                  void runSearch(item.query_text)
                }}
                className="max-w-[240px] truncate rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {item.query_text}
              </button>
            ))}
          </div>
        )}
      </form>

      {error && <ErrorBanner title="Evidence Retrieval Error" message={error} />}

      {searching ? (
        <LoadingSkeleton rows={4} />
      ) : !response ? (
        <EmptyState
          icon={<FileSearch className="h-5 w-5" />}
          title="Enter a Battery Safety Query"
          description="CORTEX retrieves source-grounded passages and labels every hit with its Cosine Similarity score (not a probability of correctness)."
        />
      ) : response.results.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No Supporting Evidence Found"
          description="No indexed passage matched this query under the current filters. Upload relevant papers or adjust filters."
        />
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="font-mono-tech text-xs text-[var(--text-secondary)]">
              {response.total_hits} retrieved passage{response.total_hits === 1 ? '' : 's'} in{' '}
              <span className="text-[var(--accent-primary)]">
                {response.latency_ms.toFixed(1)} ms
              </span>{' '}
              · {response.embedding_model} · {response.vector_store}
            </p>
            <StatusBadge tone="cyan" label={`Top-${response.top_k} · Cosine Similarity`} />
          </div>

          <div className="space-y-3.5">
            {response.results.map((hit, idx) => (
              <article key={hit.chunk_id} className="apple-card rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-tech rounded-full bg-[var(--accent-primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-primary)]">
                      #{idx + 1}
                    </span>
                    <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {hit.filename}
                    </span>
                    {hit.page_number !== null && (
                      <span className="font-mono-tech rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] text-[var(--accent-primary)]">
                        Page {hit.page_number}
                      </span>
                    )}
                    <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
                      {hit.chunk_id}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-tech text-xs font-medium text-[var(--accent-emerald)]">
                      Cosine Similarity: {hit.score.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenEvidenceSource(hit)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
                    >
                      <ExternalLink className="h-3 w-3 text-[var(--accent-primary)]" />
                      View Source
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyCitation(
                          hit.chunk_id,
                          hit.filename,
                          hit.page_number,
                          hit.text,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
                    >
                      {copiedId === hit.chunk_id ? (
                        <>
                          <Check className="h-3 w-3 text-[var(--accent-emerald)]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy Citation</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-emerald)]"
                    style={{ width: `${Math.max(4, Math.min(100, Math.round(hit.score * 100)))}%` }}
                  />
                </div>

                <p className="mt-3.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
                  {hit.text}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
