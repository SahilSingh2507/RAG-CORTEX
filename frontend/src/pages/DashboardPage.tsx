import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Database,
  ExternalLink,
  FileSearch,
  FileText,
  FolderKanban,
  Layers,
  Microscope,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react'
import type {
  DocumentMetadata,
  HealthResponse,
  NavRoute,
  SearchHistoryEntry,
  SystemStats,
} from '../types/cortex'
import { HorizontalCarousel } from '../components/common/HorizontalCarousel'
import { CortexCellVisual } from '../components/visuals/CortexCellVisual'
import { ChunkBarChart, FormatDonutChart } from '../components/visuals/CorpusCharts'
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  MetricCard,
  StatusBadge,
} from '../components/common/Primitives'

interface DashboardPageProps {
  health: HealthResponse | null
  stats: SystemStats | null
  documents: DocumentMetadata[]
  searchHistory: SearchHistoryEntry[]
  backendOnline: boolean
  isLoading: boolean
  errorMessage: string | null
  onRetryProbe: () => void
  onNavigate: (route: NavRoute) => void
  onInspectDocument: (docId: string) => void
  onOpenSourceModal: (doc: DocumentMetadata) => void
  onQuickSearch: (query: string) => void
}

const CAPABILITY_CARDS = [
  {
    tag: 'Thermal Safety',
    title: 'Thermal Runaway Indicators',
    description:
      'Retrieve early-warning venting, voltage drop, and separator breakdown evidence across peer-reviewed PDFs.',
    sampleQuery: 'What are the early warning indicators of lithium-ion battery thermal runaway?',
  },
  {
    tag: 'Multimodal Studies',
    title: 'RGB & Thermal Image Fusion',
    description:
      'Surface literature comparing surface thermography, RGB-IR fusion, and thermistor monitoring limits.',
    sampleQuery: 'Which studies investigate RGB and thermal image fusion?',
  },
  {
    tag: 'Monitoring Gaps',
    title: 'Monitoring Limitations',
    description:
      'Inspect experimental constraints and latency challenges reported in battery safety research papers.',
    sampleQuery: 'What are the limitations of existing battery safety monitoring approaches?',
  },
  {
    tag: 'Pipeline Clarity',
    title: '7-Stage Document Intelligence',
    description:
      'Audit PyMuPDF extraction, scientific text cleaning, chunking strategy, and token counts per document.',
    route: 'intelligence' as NavRoute,
  },
]

const INTEGRITY_ITEMS = [
  {
    title: 'Source-Grounded Evidence Only',
    body: 'Every retrieved passage links back to its exact uploaded filename, page number, character offset, and chunk ID. CORTEX never fabricates citations or paper titles.',
  },
  {
    title: 'Transparent Cosine Similarity',
    body: 'Scores represent L2-normalized vector cosine similarity in the active embedding space—never misrepresented as a probability of factual correctness.',
  },
  {
    title: 'Strict Vector Space Isolation',
    body: 'Switching between open-source BGE/E5 models and OpenAI encoders isolates or re-indexes collections so incompatible vector spaces are never compared.',
  },
]

export function DashboardPage({
  health,
  stats,
  documents,
  searchHistory,
  backendOnline,
  isLoading,
  errorMessage,
  onRetryProbe,
  onNavigate,
  onInspectDocument,
  onOpenSourceModal,
  onQuickSearch,
}: DashboardPageProps) {
  const prefersReduced = useReducedMotion()
  const [openAccordion, setOpenAccordion] = useState<number | null>(0)

  const formatCounts = documents.reduce(
    (acc, doc) => {
      const key = doc.file_type.toLowerCase()
      if (key === 'pdf') acc.pdf += 1
      else if (key === 'docx') acc.docx += 1
      else acc.txt += 1
      return acc
    },
    { pdf: 0, docx: 0, txt: 0 },
  )

  return (
    <div className="space-y-12 pb-6">
      {/* Apple-Inspired Editorial Hero Section */}
      <motion.section
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="apple-card relative overflow-hidden rounded-3xl p-7 sm:p-10 lg:p-12"
      >
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--accent-primary)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>CORTEX Research Platform</span>
            </div>

            <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl sm:leading-[1.08]">
              Intelligence for Battery Safety Research.
            </h1>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Ingest lithium-ion battery papers, technical reports, and safety standards. Inspect
              every processing stage and retrieve verifiable evidence with exact source and page
              citations.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--accent-primary-hover)]"
              >
                <UploadCloud className="h-4 w-4" />
                Upload Research Paper
              </button>
              <button
                type="button"
                onClick={() => onNavigate('search')}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-6 py-2.5 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
              >
                <FileSearch className="h-4 w-4 text-[var(--accent-primary)]" />
                Explore Evidence Search
              </button>
            </div>
          </div>

          {/* Interactive Battery Cell & Pipeline Visual */}
          <CortexCellVisual health={health} stats={stats} backendOnline={backendOnline} />
        </div>
      </motion.section>

      {!backendOnline && errorMessage && (
        <ErrorBanner
          title="FastAPI Research Backend Offline"
          message={`${errorMessage} Start the backend service on port 8000 or click Retry Probe.`}
          onRetry={onRetryProbe}
        />
      )}

      {/* Live Telemetry Metrics */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <LoadingSkeleton rows={1} />
          <LoadingSkeleton rows={1} />
          <LoadingSkeleton rows={1} />
          <LoadingSkeleton rows={1} />
          <LoadingSkeleton rows={1} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard
            label="Uploaded Docs"
            value={backendOnline ? (stats?.total_documents ?? 0) : 0}
            sublabel={backendOnline ? 'PDF, DOCX, TXT papers' : 'Backend offline'}
            icon={<FolderKanban className="h-4 w-4" />}
            accent="cyan"
          />
          <MetricCard
            label="Processed Docs"
            value={backendOnline ? (stats?.processed_documents ?? 0) : 0}
            sublabel={backendOnline ? '7-stage verified' : 'Awaiting connection'}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accent="emerald"
          />
          <MetricCard
            label="Indexed Chunks"
            value={backendOnline ? (stats?.total_chunks ?? 0) : 0}
            sublabel={
              backendOnline && stats
                ? `${stats.total_tokens_estimated.toLocaleString()} est. tokens`
                : '0 vector passages'
            }
            icon={<Layers className="h-4 w-4" />}
            accent="blue"
          />
          <MetricCard
            label="Embedding Model"
            value={backendOnline && health ? health.embedding_provider.toUpperCase() : 'UNSET'}
            sublabel={
              backendOnline && health ? health.embedding_model : 'Awaiting engine handshake'
            }
            icon={<Cpu className="h-4 w-4" />}
            accent="cyan"
          />
          <MetricCard
            label="Vector Database"
            value={backendOnline && health ? 'ONLINE' : 'OFFLINE'}
            sublabel={health?.vector_store ?? 'No active vector store'}
            icon={<Database className="h-4 w-4" />}
            accent={backendOnline ? 'emerald' : 'rose'}
          />
        </div>
      )}

      {/* Apple-Style Horizontal Swipeable Feature & Investigation Showcase */}
      <HorizontalCarousel
        title="Investigate Battery Safety"
        subtitle="Swipe horizontally or use arrow keys to explore core research workflows."
        ariaLabel="Battery Safety Investigation Showcase"
      >
        {CAPABILITY_CARDS.map((card) => (
          <div
            key={card.title}
            className="apple-card apple-card-interactive flex w-[290px] shrink-0 snap-start flex-col justify-between rounded-2xl p-6 sm:w-[330px]"
          >
            <div>
              <p className="font-mono-tech text-[10px] font-medium uppercase tracking-widest text-[var(--accent-primary)]">
                {card.tag}
              </p>
              <h3 className="mt-2 font-display text-lg font-semibold text-[var(--text-primary)]">
                {card.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {card.description}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (card.sampleQuery) {
                  onQuickSearch(card.sampleQuery)
                } else if (card.route) {
                  onNavigate(card.route)
                }
              }}
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] transition hover:underline"
            >
              <span>{card.sampleQuery ? 'Try this query' : 'Open inspector'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </HorizontalCarousel>

      {/* Horizontal Recent Papers Gallery (when documents exist) */}
      {documents.length > 0 && (
        <HorizontalCarousel
          title="Recent Research Papers"
          subtitle="Swipe across indexed documents to inspect stages or open source files."
          ariaLabel="Recent Research Papers Carousel"
        >
          {documents.slice(0, 8).map((doc) => (
            <div
              key={doc.doc_id}
              className="apple-card apple-card-interactive flex w-[280px] shrink-0 snap-start flex-col justify-between rounded-2xl p-5 sm:w-[310px]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                    {doc.file_type}
                  </span>
                  <StatusBadge tone="online" label={doc.status} />
                </div>
                <h3 className="mt-3 truncate font-display text-base font-semibold text-[var(--text-primary)]">
                  {doc.filename}
                </h3>
                <p className="mt-1 font-mono-tech text-[11px] text-[var(--text-secondary)]">
                  {doc.page_count} pages · {doc.chunk_count} chunks · {doc.chunk_strategy}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onInspectDocument(doc.doc_id)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
                >
                  <Microscope className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Inspect
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSourceModal(doc)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Source
                </button>
              </div>
            </div>
          ))}
        </HorizontalCarousel>
      )}

      {/* Corpus Composition & Recent Activity Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="apple-card rounded-2xl p-6 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Corpus Format Composition
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Verified breakdown of uploaded research documents
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono-tech text-xs text-[var(--text-secondary)]">
              <span>PDF {formatCounts.pdf}</span>
              <span>·</span>
              <span>DOCX {formatCounts.docx}</span>
              <span>·</span>
              <span>TXT {formatCounts.txt}</span>
            </div>
          </div>

          <FormatDonutChart documents={documents} />

          {documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={backendOnline ? 'Library Empty' : 'Backend Disconnected'}
              description="Upload battery safety PDFs, DOCX, or TXT files in Research Library to populate live corpus composition."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="rounded-full bg-[var(--accent-primary)] px-5 py-2 text-xs font-medium text-white transition hover:bg-[var(--accent-primary-hover)]"
                >
                  Open Research Library
                </button>
              }
            />
          ) : (
            <ChunkBarChart documents={documents} />
          )}
        </section>

        {/* Expandable Evidence Integrity Accordion + Search History */}
        <section className="apple-card rounded-2xl p-6 lg:col-span-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Evidence Integrity
              </h2>
            </div>
            <StatusBadge
              tone={searchHistory.length > 0 ? 'online' : 'neutral'}
              label={`${searchHistory.length} Queries`}
            />
          </div>

          <div className="space-y-2">
            {INTEGRITY_ITEMS.map((item, idx) => {
              const isOpen = openAccordion === idx
              return (
                <div
                  key={item.title}
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenAccordion(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <span>{item.title}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[var(--border-subtle)] px-4 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.body}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
