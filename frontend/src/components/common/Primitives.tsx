import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'

export type BadgeTone = 'online' | 'offline' | 'cyan' | 'blue' | 'amber' | 'neutral'

const BADGE_STYLES: Record<BadgeTone, string> = {
  online:
    'border-[color:var(--accent-emerald)]/30 bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]',
  offline:
    'border-[color:var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]',
  cyan:
    'border-[color:var(--accent-primary)]/30 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]',
  blue:
    'border-[color:var(--accent-primary)]/30 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]',
  amber:
    'border-[color:var(--accent-amber)]/30 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]',
  neutral:
    'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
}

const DOT_COLORS: Record<BadgeTone, string> = {
  online: 'bg-[var(--accent-emerald)]',
  offline: 'bg-[var(--accent-rose)]',
  cyan: 'bg-[var(--accent-primary)]',
  blue: 'bg-[var(--accent-primary)]',
  amber: 'bg-[var(--accent-amber)]',
  neutral: 'bg-[var(--text-muted)]',
}

export function StatusBadge({
  tone,
  label,
  pulse = false,
}: {
  tone: BadgeTone
  label: string
  pulse?: boolean
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide ${BADGE_STYLES[tone]}`}
    >
      <span className="relative flex h-1.5 w-1.5">
        {pulse && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${DOT_COLORS[tone]}`}
          />
        )}
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${DOT_COLORS[tone]}`} />
      </span>
      <span className="font-mono-tech uppercase">{label}</span>
    </span>
  )
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'cyan',
}: {
  label: string
  value: string | number
  sublabel: string
  icon: ReactNode
  accent?: 'cyan' | 'blue' | 'emerald' | 'amber' | 'rose'
}) {
  const accentColors = {
    cyan: 'text-[var(--accent-primary)] bg-[var(--accent-primary-soft)]',
    blue: 'text-[var(--accent-primary)] bg-[var(--accent-primary-soft)]',
    emerald: 'text-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)]',
    amber: 'text-[var(--accent-amber)] bg-[var(--accent-amber-soft)]',
    rose: 'text-[var(--accent-rose)] bg-[var(--accent-rose-soft)]',
  }[accent]

  return (
    <div className="apple-card apple-card-interactive rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
          <p className="mt-2 truncate font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-[26px]">
            {value}
          </p>
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accentColors}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-3 text-xs text-[var(--text-muted)]">{sublabel}</p>
    </div>
  )
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--accent-primary)]">
          {eyebrow}
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-elevated)] px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div className="skeleton-shimmer h-3.5 w-1/3 rounded" />
          <div className="skeleton-shimmer mt-3 h-3 w-4/5 rounded" />
          <div className="skeleton-shimmer mt-2 h-3 w-2/3 rounded" />
        </div>
      ))}
    </div>
  )
}

export function ErrorBanner({
  title,
  message,
  onRetry,
}: {
  title: string
  message: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-[color:var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-rose)]" />
        <div>
          <p className="font-display text-sm font-semibold text-[var(--text-primary)]">{title}</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry Probe
        </button>
      )}
    </div>
  )
}
