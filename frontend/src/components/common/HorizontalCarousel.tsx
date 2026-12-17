import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface HorizontalCarouselProps {
  title: string
  subtitle?: string
  ariaLabel: string
  children: ReactNode
}

/**
 * Apple Store-inspired horizontal swipeable gallery with CSS scroll-snap,
 * touch swipe support, mouse wheel/scroll, floating chevron controls, and
 * ArrowLeft / ArrowRight keyboard navigation.
 */
export function HorizontalCarousel({
  title,
  subtitle,
  ariaLabel,
  children,
}: HorizontalCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)

  const syncScrollButtons = () => {
    const el = trackRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 8)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8)
  }

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current
    if (!el) return
    const step = Math.max(280, Math.round(el.clientWidth * 0.72))
    el.scrollBy({ left: direction * step, behavior: 'smooth' })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      scrollByStep(1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      scrollByStep(-1)
    }
  }

  return (
    <section aria-label={ariaLabel} className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            disabled={!canScrollLeft}
            aria-label={`Scroll ${title} left`}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            disabled={!canScrollRight}
            aria-label={`Scroll ${title} right`}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-interactive)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        tabIndex={0}
        onScroll={syncScrollButtons}
        onKeyDown={handleKeyDown}
        className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-2xl"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {children}
      </div>
    </section>
  )
}
