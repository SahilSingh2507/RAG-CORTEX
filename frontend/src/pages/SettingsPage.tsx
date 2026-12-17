import { Moon, RotateCcw, Settings, Sun, Volume2 } from 'lucide-react'
import type { AudioState, HealthResponse, NavRoute } from '../types/cortex'
import type { ThemeMode } from '../styles/theme'
import { SectionHeader, StatusBadge } from '../components/common/Primitives'

interface SettingsPageProps {
  health: HealthResponse | null
  backendOnline: boolean
  audioState: AudioState
  onToggleMute: () => void
  onReplayIntro: () => void
  theme: ThemeMode
  onToggleTheme: () => void
  onNavigate: (route: NavRoute) => void
}

export function SettingsPage({
  health,
  backendOnline,
  audioState,
  onToggleMute,
  onReplayIntro,
  theme,
  onToggleTheme,
  onNavigate,
}: SettingsPageProps) {
  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Platform Preferences"
        title="Settings"
        description="Configure Light/Dark appearance, startup sonic identity, and inspect active backend environment & model bindings."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Theme Preference */}
        <section className="apple-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              {theme === 'dark' ? (
                <Moon className="h-5 w-5 text-[var(--accent-primary)]" />
              ) : (
                <Sun className="h-5 w-5 text-[var(--accent-amber)]" />
              )}
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Appearance &amp; Theme
              </h2>
            </div>
            <StatusBadge tone="cyan" label={theme} />
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Switch smoothly between Apple-inspired luminous Light mode and Obsidian Dark mode. Your
            preference is persisted locally across sessions.
          </p>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[var(--accent-primary-hover)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Switch to {theme === 'dark' ? 'Light Theme' : 'Dark Theme'}
          </button>
        </section>

        {/* Opening Audio & Motion */}
        <section className="apple-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-5 w-5 text-[var(--accent-primary)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Startup Audio &amp; Intro
              </h2>
            </div>
            <StatusBadge tone={audioState === 'muted' ? 'neutral' : 'cyan'} label={audioState} />
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            CORTEX plays its original synthesized startup audio (
            <code className="font-mono-tech text-[var(--text-primary)]">cortex-startup.wav</code>)
            once on initial launch when permitted by browser autoplay rules.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
            >
              <Volume2 className="h-4 w-4 text-[var(--accent-primary)]" />
              {audioState === 'muted' ? 'Turn Sound On' : 'Turn Sound Off'}
            </button>

            <button
              type="button"
              onClick={onReplayIntro}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <RotateCcw className="h-4 w-4" />
              Replay Opening Sequence
            </button>
          </div>
        </section>

        {/* Backend Runtime Bindings */}
        <section className="apple-card rounded-2xl p-6 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <Settings className="h-5 w-5 text-[var(--accent-primary)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Model &amp; Vector Environment
              </h2>
            </div>
            <StatusBadge
              tone={backendOnline ? 'online' : 'offline'}
              label={backendOnline ? 'Connected' : 'Offline'}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <p className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                Active Encoder
              </p>
              <p className="mt-1 font-mono-tech text-xs text-[var(--text-primary)]">
                {health ? `${health.embedding_provider} · ${health.embedding_model}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <p className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                Vector Backend
              </p>
              <p className="mt-1 font-mono-tech text-xs text-[var(--text-primary)]">
                {health?.vector_store ?? '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <p className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                OpenAI Env Key
              </p>
              <p className="mt-1 font-mono-tech text-xs text-[var(--text-primary)]">
                {health
                  ? health.openai_configured
                    ? 'OPENAI_API_KEY configured'
                    : 'Not set in backend .env'
                  : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('embeddings')}
              className="rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
            >
              Configure Embedding Model →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('vectors')}
              className="rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
            >
              Configure Vector Store →
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
