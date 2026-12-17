import type { DocumentMetadata } from '../../types/cortex'

export function FormatDonutChart({ documents }: { documents: DocumentMetadata[] }) {
  const counts = documents.reduce(
    (acc, doc) => {
      const k = doc.file_type.toLowerCase()
      if (k === 'pdf') acc.pdf += 1
      else if (k === 'docx') acc.docx += 1
      else acc.txt += 1
      return acc
    },
    { pdf: 0, docx: 0, txt: 0 },
  )
  const total = documents.length
  const radius = 38
  const circumference = 2 * Math.PI * radius

  const segments = [
    { label: 'PDF', count: counts.pdf, color: 'var(--accent-primary)' },
    { label: 'DOCX', count: counts.docx, color: 'var(--accent-emerald)' },
    { label: 'TXT', count: counts.txt, color: 'var(--accent-amber)' },
  ]

  let offsetAccumulator = 0

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-28 w-28 -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="var(--border-default)"
            strokeWidth="10"
            strokeDasharray={total === 0 ? '4 4' : 'none'}
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count === 0) return null
              const dashLen = (seg.count / total) * circumference
              const dashOffset = -offsetAccumulator
              offsetAccumulator += dashLen
              return (
                <circle
                  key={seg.label}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="10"
                  strokeDasharray={`${dashLen} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                />
              )
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-xl font-semibold text-[var(--text-primary)]">
            {total}
          </span>
          <span className="font-mono-tech text-[9px] uppercase text-[var(--text-muted)]">
            DOCS
          </span>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-3 gap-2.5 w-full">
        {segments.map((seg) => (
          <div
            key={seg.label}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} />
              <span className="font-mono-tech text-[10px] text-[var(--text-secondary)]">
                {seg.label}
              </span>
            </div>
            <p className="mt-1.5 font-display text-lg font-semibold text-[var(--text-primary)]">
              {seg.count}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ChunkBarChart({ documents }: { documents: DocumentMetadata[] }) {
  if (documents.length === 0) return null
  const slice = documents.slice(0, 5)
  const maxChunks = Math.max(...slice.map((d) => d.chunk_count), 1)

  return (
    <div className="space-y-2.5 pt-2">
      <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
        Indexed Chunk Density by Document
      </p>
      {slice.map((doc) => {
        const pct = Math.max(8, Math.round((doc.chunk_count / maxChunks) * 100))
        return (
          <div key={doc.doc_id} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="max-w-[240px] truncate font-medium text-[var(--text-primary)]">
                {doc.filename}
              </span>
              <span className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
                {doc.chunk_count} chunks · {doc.token_estimate} tokens
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
