import { useMemo, useRef, useState, type DragEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Microscope,
  Search,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import type { ChunkStrategy, DocumentMetadata } from '../types/cortex'
import { apiClient, ApiClientError } from '../services/api'
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SectionHeader,
  StatusBadge,
} from '../components/common/Primitives'

interface ResearchLibraryPageProps {
  documents: DocumentMetadata[]
  backendOnline: boolean
  isLoading: boolean
  onRefresh: () => Promise<void>
  onInspectDocument: (docId: string) => void
  onOpenSourceModal: (doc: DocumentMetadata) => void
}

export function ResearchLibraryPage({
  documents,
  backendOnline,
  isLoading,
  onRefresh,
  onInspectDocument,
  onOpenSourceModal,
}: ResearchLibraryPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [filterText, setFilterText] = useState('')

  const [chunkStrategy, setChunkStrategy] = useState<ChunkStrategy>('recursive')
  const [chunkSize, setChunkSize] = useState(800)
  const [chunkOverlap, setChunkOverlap] = useState(150)

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )

  const filteredDocuments = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return documents
    return documents.filter(
      (doc) =>
        doc.filename.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        doc.file_type.toLowerCase().includes(q),
    )
  }, [documents, filterText])

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setFeedback(null)
    setUploading(true)
    try {
      let count = 0
      let lastMsg = ''
      for (const file of Array.from(files)) {
        const res = await apiClient.uploadDocument(file, {
          chunkStrategy,
          chunkSize,
          chunkOverlap: Math.min(chunkOverlap, chunkSize - 50),
        })
        count += 1
        lastMsg = res.message
      }
      await onRefresh()
      setFeedback({
        type: 'success',
        message:
          count === 1
            ? lastMsg
            : `Processed and indexed ${count} research documents (${chunkStrategy} strategy).`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'Document upload failed. Verify backend status and supported format (.pdf, .docx, .txt).',
      })
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    if (!backendOnline || uploading) return
    void handleUploadFiles(event.dataTransfer.files)
  }

  const handleDelete = async (docId: string, filename: string) => {
    setDeletingId(docId)
    setFeedback(null)
    try {
      await apiClient.deleteDocument(docId)
      await onRefresh()
      setFeedback({
        type: 'success',
        message: `Deleted "${filename}" and purged associated chunks, pages, and vectors.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to delete document.',
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Corpus Ingestion & Management"
        title="Research Library"
        description="Upload battery safety research papers (.pdf via PyMuPDF, .docx, .txt) with configurable chunking strategies, scanned-PDF detection, and source inspection."
      />

      {!backendOnline && (
        <ErrorBanner
          title="Backend Offline"
          message="Connect the FastAPI backend on port 8000 to upload, parse, and manage research documents."
          onRetry={() => void onRefresh()}
        />
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-3 rounded-2xl border p-4 text-sm ${
            feedback.type === 'success'
              ? 'border-[color:var(--accent-emerald)]/30 bg-[var(--accent-emerald-soft)] text-[var(--text-primary)]'
              : 'border-[color:var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] text-[var(--text-primary)]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Ingestion Studio */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="apple-card rounded-2xl p-6 lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <SlidersHorizontal className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Ingestion Parameters
            </h2>
          </div>

          <label className="block space-y-1.5">
            <span className="font-mono-tech block text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Chunking Strategy
            </span>
            <select
              value={chunkStrategy}
              onChange={(e) => setChunkStrategy(e.target.value as ChunkStrategy)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="recursive">Recursive (Boundary-Aware)</option>
              <option value="fixed">Fixed-Size Window</option>
              <option value="semantic">Semantic (Sentence Coherence)</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="font-mono-tech block text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                Chunk Size
              </span>
              <select
                value={chunkSize}
                onChange={(e) => setChunkSize(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {[400, 600, 800, 1000, 1200].map((size) => (
                  <option key={size} value={size}>
                    {size} chars
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono-tech block text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                Overlap
              </span>
              <select
                value={chunkOverlap}
                onChange={(e) => setChunkOverlap(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {[0, 75, 150, 225].map((ov) => (
                  <option key={ov} value={ov}>
                    {ov} chars
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            PyMuPDF checks PDF pages for missing text layers and flags suspected scanned papers for
            future OCR processing.
          </p>
        </section>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (backendOnline) setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`apple-card flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition lg:col-span-8 ${
            isDragging
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
              : 'border-[var(--border-default)]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt"
            onChange={(e) => void handleUploadFiles(e.target.files)}
            className="hidden"
            disabled={!backendOnline || uploading}
          />

          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
            <UploadCloud className={`h-6 w-6 ${uploading ? 'animate-bounce' : ''}`} />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
            {uploading ? 'Running 7-Stage Pipeline...' : 'Drop Research Papers or Select Files'}
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-[var(--text-secondary)]">
            Supports <span className="font-mono-tech font-medium">.PDF</span>,{' '}
            <span className="font-mono-tech font-medium">.DOCX</span>, and{' '}
            <span className="font-mono-tech font-medium">.TXT</span> up to 25 MB. Active
            chunking:{' '}
            <span className="font-mono-tech text-[var(--accent-primary)]">{chunkStrategy}</span> (
            {chunkSize}/{chunkOverlap}).
          </p>

          <button
            type="button"
            disabled={!backendOnline || uploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <UploadCloud className="h-4 w-4" />
            {uploading ? 'Processing...' : 'Select Documents'}
          </button>
        </div>
      </div>

      {/* Document Repository */}
      <section className="apple-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Library Repository
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {documents.length} source document{documents.length === 1 ? '' : 's'} registered
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {documents.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter papers..."
                  className="rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-1.5 pr-3.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            )}
            <StatusBadge
              tone={documents.length > 0 ? 'online' : 'neutral'}
              label={`${documents.length} Docs`}
            />
          </div>
        </div>

        <div className="mt-5">
          {isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Research Library Empty"
              description="Upload lithium-ion battery safety papers above to extract text, metadata, and searchable vector chunks."
            />
          ) : filteredDocuments.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No Matching Papers"
              description={`No document matched "${filterText}".`}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="pb-3 pr-4">Document</th>
                    <th className="pb-3 pr-4">Strategy</th>
                    <th className="pb-3 pr-4">Pages / Chunks</th>
                    <th className="pb-3 pr-4">Est. Tokens</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredDocuments.map((doc) => (
                    <tr key={doc.doc_id} className="transition hover:bg-[var(--bg-elevated)]">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-xs truncate font-medium text-[var(--text-primary)]">
                              {doc.filename}
                            </p>
                            <p className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                              {doc.file_type.toUpperCase()} · {(doc.file_size_bytes / 1024).toFixed(1)} KB
                              {doc.author ? ` · ${doc.author}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech text-[var(--text-secondary)]">
                        {doc.chunk_strategy} ({doc.chunk_size}/{doc.chunk_overlap})
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech text-[var(--text-secondary)]">
                        {doc.page_count}p · {doc.chunk_count} chunks
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech text-[var(--text-secondary)]">
                        {doc.token_estimate.toLocaleString()}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge tone="online" label={doc.status} />
                          {doc.is_scanned_suspected && (
                            <StatusBadge tone="amber" label="OCR Hook" />
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectDocument(doc.doc_id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-medium text-[var(--accent-primary)] transition hover:bg-[var(--bg-interactive)]"
                          >
                            <Microscope className="h-3.5 w-3.5" />
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSourceModal(doc)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Source
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === doc.doc_id}
                            onClick={() => void handleDelete(doc.doc_id, doc.filename)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-rose)] hover:text-[var(--accent-rose)] disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deletingId === doc.doc_id ? '...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
