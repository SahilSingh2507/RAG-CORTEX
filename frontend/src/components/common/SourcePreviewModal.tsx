import { useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ExternalLink, FileText, X } from 'lucide-react'
import { apiClient } from '../../services/api'

interface SourcePreviewModalProps {
  docId: string | null
  filename: string
  fileType: string
  pageNumber?: number | null
  passageText?: string | null
  onClose: () => void
}

export function SourcePreviewModal({
  docId,
  filename,
  fileType,
  pageNumber,
  passageText,
  onClose,
}: SourcePreviewModalProps) {
  const prefersReduced = useReducedMotion()

  useEffect(() => {
    if (!docId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [docId, onClose])

  const fileUrl = docId
    ? `${apiClient.getDocumentFileUrl(docId)}${fileType === 'pdf' && pageNumber ? `#page=${pageNumber}` : ''}`
    : ''

  return (
    <AnimatePresence>
      {docId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Source preview for ${filename}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md"
            onClick={onClose}
          />

          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 12 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                    {filename}
                  </h3>
                  <p className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
                    {fileType.toUpperCase()} {pageNumber ? `· Page ${pageNumber}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Raw File
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close source preview"
                  className="rounded-full p-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-interactive)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {passageText && (
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
                  <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                    Retrieved Evidence Passage
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
                    {passageText}
                  </p>
                </div>
              )}

              {fileType === 'pdf' || fileType === 'txt' ? (
                <iframe
                  title={`Document viewer for ${filename}`}
                  src={fileUrl}
                  className="h-[52vh] w-full rounded-xl border border-[var(--border-subtle)] bg-white"
                />
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--border-default)] p-8 text-center text-sm text-[var(--text-secondary)]">
                  DOCX binary preview is not rendered inline by browsers. Use{' '}
                  <span className="font-medium text-[var(--text-primary)]">Open Raw File</span>{' '}
                  above or inspect extracted text in Document Intelligence.
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
