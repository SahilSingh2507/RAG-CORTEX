import type { AudioState } from '../types/cortex'

const STORAGE_MUTE_KEY = 'cortex_audio_muted'
const STARTUP_AUDIO_URL = '/audio/cortex-startup.wav'

/**
 * Autoplay-safe audio controller for the original CORTEX startup sonic identity
 * (`/audio/cortex-startup.wav`). Handles browser autoplay blocks gracefully,
 * persists user mute preference in localStorage, and never replays on route changes.
 */
class StartupAudioController {
  private audioEl: HTMLAudioElement | null = null
  private listeners = new Set<(state: AudioState) => void>()
  private currentState: AudioState = 'idle'
  private gestureArmed = false

  constructor() {
    if (this.isMuted()) {
      this.currentState = 'muted'
    }
  }

  public isMuted(): boolean {
    try {
      return window.localStorage.getItem(STORAGE_MUTE_KEY) === 'true'
    } catch {
      return false
    }
  }

  public setMuted(muted: boolean): void {
    try {
      window.localStorage.setItem(STORAGE_MUTE_KEY, String(muted))
    } catch {
      // Ignore storage access errors in restricted contexts
    }

    if (muted) {
      this.stop()
      this.setState('muted')
    } else {
      this.setState('idle')
    }
  }

  public getState(): AudioState {
    return this.currentState
  }

  public subscribe(listener: (state: AudioState) => void): () => void {
    this.listeners.add(listener)
    listener(this.currentState)
    return () => {
      this.listeners.delete(listener)
    }
  }

  public stop(): void {
    if (this.audioEl) {
      this.audioEl.pause()
      this.audioEl.currentTime = 0
    }
  }

  private setState(next: AudioState): void {
    this.currentState = next
    this.listeners.forEach((cb) => cb(next))
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null
    if (!this.audioEl) {
      this.audioEl = new Audio(STARTUP_AUDIO_URL)
      this.audioEl.preload = 'auto'
      this.audioEl.volume = 0.55
      this.audioEl.addEventListener('ended', () => {
        if (this.currentState === 'playing') {
          this.setState('played')
        }
      })
    }
    return this.audioEl
  }

  public async playStartupSequence(fromUserGesture = false): Promise<boolean> {
    if (this.isMuted()) {
      this.setState('muted')
      return false
    }

    const el = this.ensureAudioElement()
    if (!el) return false

    try {
      el.currentTime = 0
      const playResult = el.play()
      if (playResult && typeof playResult.then === 'function') {
        await playResult
      }
      this.setState('playing')
      return true
    } catch {
      // Autoplay blocked by browser policy or unsupported in headless test DOM
      this.setState('blocked')
      if (!fromUserGesture) {
        this.armGestureUnlock()
      }
      return false
    }
  }

  public armGestureUnlock(): void {
    if (this.gestureArmed || typeof window === 'undefined') return
    this.gestureArmed = true

    const unlock = async () => {
      this.gestureArmed = false
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      if (!this.isMuted() && this.currentState === 'blocked') {
        await this.playStartupSequence(true)
      }
    }

    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
  }
}

export const startupAudio = new StartupAudioController()
