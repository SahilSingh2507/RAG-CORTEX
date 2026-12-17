import { useState, type ReactNode } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import {
  Activity,
  Cpu,
  Database,
  FileSearch,
  FlaskConical,
  FolderKanban,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { AudioState, HealthResponse, NavRoute } from '../../types/cortex'
import type { ThemeMode } from '../../styles/theme'
import { StatusBadge } from '../common/Primitives'
import { CortexLogoMark } from '../intro/OpeningSequence'

interface AppShellProps {
  activeRoute: NavRoute
  onNavigate: (route: NavRoute) => void
  health: HealthResponse | null
  backendOnline: boolean
  isProbing: boolean
  onRefreshProbe: () => void
  audioState: AudioState
  onToggleMute: () => void
  onReplayIntro: () => void
  theme: ThemeMode
  onToggleTheme: () => void
  documentCount: number
  children: ReactNode
}

const NAV_ITEMS: Array<{
  id: NavRoute
  label: string
  sublabel: string
  icon: typeof Activity
}> = [
  { id: 'dashboard', label: 'Dashboard', sublabel: 'Research overview', icon: Activity },
  { id: 'library', label: 'Research Library', sublabel: 'Papers & safety reports', icon: FolderKanban },
  { id: 'intelligence', label: 'Document Intelligence', sublabel: 'Pipeline & chunks', icon: Cpu },
  { id: 'embeddings', label: 'Embedding Laboratory', sublabel: 'BGE, E5 & OpenAI lab', icon: FlaskConical },
  { id: 'search', label: 'Evidence Search', sublabel: 'Source-grounded retrieval', icon: FileSearch },
  { id: 'vectors', label: 'Vector Intelligence', sublabel: 'Index & metric status', icon: Database },
  { id: 'settings', label: 'Settings', sublabel: 'Theme, models & audio', icon: Settings },
]

export function AppShell({
  activeRoute,
  onNavigate,
  health,
  backendOnline,
  isProbing,
  onRefreshProbe,
  audioState,
  onToggleMute,
  onReplayIntro,
  theme,
  onToggleTheme,
  documentCount,
  children,
}: AppShellProps) {
  const prefersReduced = useReducedMotion()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const currentNav = NAV_ITEMS.find((item) => item.id === activeRoute) ?? NAV_ITEMS[0]

  const handleSelectRoute = (route: NavRoute) => {
    onNavigate(route)
    setMobileOpen(false)
  }

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <button
            type="button"
            onClick={() => handleSelectRoute('dashboard')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <CortexLogoMark className="h-8 w-8 shrink-0" />
            {(!sidebarCollapsed || isMobile) && (
              <div className="overflow-hidden">
                <p className="font-display text-sm font-semibold tracking-[0.2em] text-[var(--text-primary)]">
                  CORTEX
                </p>
                <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                  Battery Safety AI
                </p>
              </div>
            )}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-interactive)] hover:text-[var(--text-primary)]"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className="hidden rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-interactive)] hover:text-[var(--text-primary)] lg:inline-flex"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        <nav className="mt-4 space-y-1 px-3" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeRoute === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectRoute(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-interactive)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? 'nav-pill-mobile' : 'nav-pill-desktop'}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl border border-[color:var(--accent-primary)]/30 bg-[var(--accent-primary-soft)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                />
                {(!sidebarCollapsed || isMobile) && (
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">{item.label}</span>
                      {item.id === 'library' && (
                        <span className="font-mono-tech rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                          {documentCount}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">{item.sublabel}</p>
                  </div>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-3">
        <div
          className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 ${
            sidebarCollapsed && !isMobile ? 'flex justify-center p-2' : ''
          }`}
        >
          {sidebarCollapsed && !isMobile ? (
            <Database
              className={`h-4 w-4 ${
                backendOnline ? 'text-[var(--accent-emerald)]' : 'text-[var(--accent-rose)]'
              }`}
            />
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Engine Link
                </span>
                <span
                  className={`font-mono-tech text-[10px] uppercase ${
                    backendOnline ? 'text-[var(--accent-emerald)]' : 'text-[var(--accent-rose)]'
                  }`}
                >
                  {backendOnline ? 'CONNECTED' : 'OFFLINE'}
                </span>
              </div>
              <p className="truncate font-mono-tech text-[11px] text-[var(--text-secondary)]">
                {health
                  ? `${health.embedding_model} · ${health.vector_store}`
                  : 'Awaiting FastAPI service'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? 'w-[76px]' : 'w-68'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={prefersReduced ? { opacity: 0 } : { x: -280 }}
              animate={prefersReduced ? { opacity: 1 } : { x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { x: -280 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-72 max-w-[85vw]"
            >
              {sidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col bg-cortex-grid bg-cortex-atmosphere">
        {/* Frosted Sticky Apple-Inspired Navigation Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 text-[var(--text-primary)] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="hidden items-center gap-2 text-xs text-[var(--text-secondary)] sm:flex">
              <span className="font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                CORTEX
              </span>
              <span className="opacity-40">/</span>
              <span className="font-medium text-[var(--text-primary)]">{currentNav.label}</span>
            </div>

            <StatusBadge
              tone={backendOnline ? 'online' : 'offline'}
              label={backendOnline ? 'Backend Connected' : 'Backend Offline'}
              pulse={backendOnline}
            />
          </div>

          <div className="flex items-center gap-2">
            {activeRoute !== 'search' && (
              <button
                type="button"
                onClick={() => onNavigate('search')}
                className="hidden items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] md:inline-flex"
              >
                <Search className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Search Evidence</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              )}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={onRefreshProbe}
              disabled={isProbing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)] disabled:opacity-60"
              title="Refresh live backend telemetry"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isProbing ? 'animate-spin text-[var(--accent-primary)]' : ''}`}
              />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
              aria-label={audioState === 'muted' ? 'Turn sound on' : 'Turn sound off'}
              title={audioState === 'muted' ? 'Turn sound on' : 'Turn sound off'}
            >
              {audioState === 'muted' ? (
                <VolumeX className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              )}
              <span className="hidden xl:inline">
                {audioState === 'muted' ? 'Sound Off' : 'Sound On'}
              </span>
            </button>

            <button
              type="button"
              onClick={onReplayIntro}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              title="Replay opening animation and startup sound"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Replay Intro</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-10">
          <motion.div
            key={activeRoute}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-6 py-5">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center">
            <p>
              <span className="font-semibold text-[var(--text-primary)]">CORTEX</span> — Battery
              Safety Intelligence &amp; Source-Grounded Evidence Retrieval
            </p>
            <p className="font-mono-tech text-[11px]">
              Evidence-only retrieval · No fabricated citations · Theme:{' '}
              {theme === 'dark' ? 'Dark' : 'Light'}
            </p>
          </div>
        </footer>
      </div>
    </div>
  )
}
