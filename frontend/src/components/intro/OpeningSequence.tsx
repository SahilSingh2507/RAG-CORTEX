import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Volume2, VolumeX } from 'lucide-react'
import { startupAudio } from '../../audio/startupAudio'
import type { AudioState } from '../../types/cortex'

interface OpeningSequenceProps {
  onComplete: () => void
}

export function CortexLogoMark({ className = 'h-16 w-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <polygon
        points="40,6 70,23 70,57 40,74 10,57 10,23"
        stroke="var(--accent-primary)"
        strokeOpacity="0.6"
        strokeWidth="1.75"
        fill="var(--bg-surface)"
      />
      <polygon
        points="40,17 60,28.5 60,51.5 40,63 20,51.5 20,28.5"
        stroke="var(--accent-primary)"
        strokeOpacity="0.32"
        strokeWidth="1.25"
      />
      <path
        d="M49 30.5A12.5 12.5 0 1 0 49 49.5"
        stroke="var(--accent-primary)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="40" cy="40" r="3.2" fill="var(--accent-primary)" />
    </svg>
  )
}

export function OpeningSequence({ onComplete }: OpeningSequenceProps) {
  const prefersReduced = useReducedMotion()
  const [audioState, setAudioState] = useState<AudioState>(() => startupAudio.getState())
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    const unsubscribe = startupAudio.subscribe(setAudioState)
    void startupAudio.playStartupSequence()

    const totalDelay = prefersReduced ? 850 : 2850
    const exitTimer = window.setTimeout(() => {
      setExiting(true)
      window.setTimeout(onComplete, prefersReduced ? 150 : 350)
    }, totalDelay)

    return () => {
      unsubscribe()
      window.clearTimeout(exitTimer)
    }
  }, [onComplete, prefersReduced])

  const handleToggleSound = () => {
    const nextMuted = !startupAudio.isMuted()
    startupAudio.setMuted(nextMuted)
    if (!nextMuted) {
      void startupAudio.playStartupSequence(true)
    }
  }

  const handleEnableSound = async () => {
    startupAudio.setMuted(false)
    await startupAudio.playStartupSequence(true)
  }

  const handleSkip = () => {
    setExiting(true)
    window.setTimeout(onComplete, 180)
  }

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: prefersReduced ? 0.15 : 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg-canvas)] bg-cortex-grid px-6"
      role="dialog"
      aria-label="CORTEX Startup Sequence"
    >
      <div className="pointer-events-none absolute inset-0 bg-cortex-atmosphere" />

      <div className="absolute top-6 right-6 left-6 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
          <span className="font-mono-tech uppercase tracking-[0.2em]">CORTEX // 0.3</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleSound}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)]"
            aria-label={audioState === 'muted' ? 'Turn sound on' : 'Turn sound off'}
          >
            {audioState === 'muted' ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Sound Off</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Sound On</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
          >
            <span>Skip Intro</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-col items-center text-center">
        <div className="relative flex h-40 w-40 items-center justify-center">
          {!prefersReduced && (
            <>
              <motion.div
                initial={{ scale: 0.72, opacity: 0 }}
                animate={{ scale: 1.18, opacity: [0, 0.35, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full border border-[var(--accent-primary)]/40"
              />
              <motion.div
                initial={{ rotate: 0 }}
                animate={{ rotate: 360 }}
                transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
                className="absolute inset-3 rounded-full border border-dashed border-[var(--accent-primary)]/30"
              />
            </>
          )}

          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.84 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          >
            <CortexLogoMark className="h-24 w-24" />
          </motion.div>
        </div>

        <motion.h1
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: prefersReduced ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mt-4 font-display text-4xl font-semibold tracking-[0.26em] text-[var(--text-primary)] sm:text-5xl"
        >
          CORTEX
        </motion.h1>

        <motion.p
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: prefersReduced ? 0 : 0.75, ease: [0.22, 1, 0.36, 1] }}
          className="mt-3 text-sm font-medium tracking-wide text-[var(--accent-primary)] sm:text-base"
        >
          Intelligence for Battery Safety Research.
        </motion.p>

        <div className="mt-8 h-1 w-64 overflow-hidden rounded-full bg-[var(--border-subtle)]">
          <motion.div
            initial={{ width: prefersReduced ? '100%' : '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: prefersReduced ? 0.2 : 2.55, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-[var(--accent-primary)]"
          />
        </div>

        {audioState === 'blocked' && (
          <button
            type="button"
            onClick={handleEnableSound}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] px-4 py-2 text-xs font-medium text-[var(--accent-primary)] transition hover:opacity-90"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Enable Startup Sound</span>
          </button>
        )}
      </div>
    </motion.div>
  )
}
