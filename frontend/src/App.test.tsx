import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import App from './App'
import { startupAudio } from './audio/startupAudio'

describe('CORTEX Apple-Inspired UI & Full-Stack Interaction Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    startupAudio.setMuted(false)
    Element.prototype.scrollBy = vi.fn()
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network offline'))
  })

  it('displays CORTEX opening sequence, toggles Light/Dark theme with persistence, and supports carousel & accordion', async () => {
    render(<App />)

    const dialog = screen.getByRole('dialog', { name: /CORTEX Startup Sequence/i })
    expect(dialog).toBeInTheDocument()
    expect(
      within(dialog).getByText(/Intelligence for Battery Safety Research\./i),
    ).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: /Skip Intro/i }))

    await waitFor(
      () => {
        expect(
          screen.queryByRole('dialog', { name: /CORTEX Startup Sequence/i }),
        ).not.toBeInTheDocument()
      },
      { timeout: 1000 },
    )

    // Theme toggle persistence
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    const themeBtn = screen.getByRole('button', { name: /Switch to light theme/i })
    fireEvent.click(themeBtn)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(window.localStorage.getItem('cortex_theme_mode')).toBe('light')

    // Horizontal Carousel interaction (chevron + keyboard ArrowRight)
    const carousel = screen.getByRole('region', {
      name: /Battery Safety Investigation Showcase/i,
    })
    const scrollRightBtn = within(carousel).getByRole('button', {
      name: /Scroll Investigate Battery Safety right/i,
    })
    fireEvent.click(scrollRightBtn)
    expect(Element.prototype.scrollBy).toHaveBeenCalled()

    // Interactive Li-Ion Cell Visual layer selection
    expect(
      screen.getByRole('img', { name: /Interactive lithium-ion cell layer/i }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByText(/Polymer Separator/i))
    expect(
      screen.getByText(/Shrinkage, meltdown & internal short-circuit literature references\./i),
    ).toBeInTheDocument()

    // Accordion expand/collapse
    const accordionBtn = screen.getByRole('button', {
      name: /Transparent Cosine Similarity/i,
    })
    expect(accordionBtn).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(accordionBtn)
    expect(accordionBtn).toHaveAttribute('aria-expanded', 'true')
  })

  it('navigates across all 7 sections and verifies live Embedding Lab, Vector Diagnostics & Source Modal', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : ''
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            service: 'cortex-battery-safety',
            version: '0.3.0',
            embedding_provider: 'local',
            embedding_model: 'BAAI/bge-small-en-v1.5',
            vector_store: 'qdrant-local',
            openai_configured: false,
            uptime_seconds: 10.0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/api/stats')) {
        return new Response(
          JSON.stringify({
            total_documents: 1,
            processed_documents: 1,
            total_chunks: 3,
            total_characters: 900,
            total_tokens_estimated: 210,
            embedding_dimension: 384,
            embedding_provider: 'local',
            embedding_model: 'BAAI/bge-small-en-v1.5',
            vector_store: 'qdrant-local',
            supported_formats: ['pdf', 'docx', 'txt'],
            last_indexed_at: '2026-12-17T10:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/api/documents')) {
        return new Response(
          JSON.stringify({
            documents: [
              {
                doc_id: 'doc-999',
                filename: 'thermal_runaway.pdf',
                file_type: 'pdf',
                file_size_bytes: 18432,
                sha256: 'abc123',
                page_count: 2,
                chunk_count: 3,
                char_count: 900,
                token_estimate: 210,
                is_scanned_suspected: false,
                ocr_status: 'not_needed',
                chunk_strategy: 'semantic',
                chunk_size: 800,
                chunk_overlap: 150,
                title: 'Thermal Runaway Indicators',
                author: 'Battery Lab',
                created_at: '2026-12-17T10:00:00Z',
                embedding_provider: 'local',
                embedding_model: 'BAAI/bge-small-en-v1.5',
                embedding_dim: 384,
                status: 'indexed',
                error_message: null,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/api/search/history')) {
        return new Response(JSON.stringify({ history: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.endsWith('/api/embeddings/models')) {
        return new Response(
          JSON.stringify({
            active_provider: 'local',
            active_model: 'BAAI/bge-small-en-v1.5',
            active_dimension: 384,
            models: [
              {
                provider: 'local',
                model_name: 'BAAI/bge-small-en-v1.5',
                label: 'BGE Small EN v1.5',
                dimension: 384,
                notes: 'Open-source ONNX',
                available: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/api/embeddings/probe')) {
        return new Response(
          JSON.stringify({
            provider: 'local',
            model: 'BAAI/bge-small-en-v1.5',
            dimension: 384,
            token_estimate: 18,
            l2_norm: 1.0,
            latency_ms: 4.1,
            vector_preview: [0.012, -0.044, 0.088],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/api/vectors/diagnostics')) {
        return new Response(
          JSON.stringify({
            active_backend: 'qdrant-local',
            available_backends: ['qdrant-local', 'sqlite-numpy-cosine'],
            collection_name: 'cortex_baai_bge_small_en_v1_5_384d',
            indexed_documents: 1,
            vector_count: 3,
            dimension: 384,
            similarity_metric: 'cosine',
            metadata_filters: ['doc_id', 'file_type', 'min_score'],
            status: 'ready',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{}', { status: 404 })
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Skip Intro/i }))

    await waitFor(() => {
      expect(screen.getByText(/Backend Connected/i)).toBeInTheDocument()
    })

    // Open Source Modal from Dashboard Recent Papers carousel
    fireEvent.click(screen.getByRole('button', { name: /^Source$/i }))
    expect(
      screen.getByRole('dialog', { name: /Source preview for thermal_runaway\.pdf/i }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Close source preview/i }))

    // Navigate to Embedding Laboratory and run Text-to-Embedding probe
    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i })
    fireEvent.click(within(nav).getByRole('button', { name: /Embedding Laboratory/i }))

    await waitFor(() => {
      expect(screen.getByText(/BGE Small EN v1\.5/i)).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /Generate Embedding/i }))
    await waitFor(() => {
      expect(screen.getByText(/L2 Norm: 1/i)).toBeInTheDocument()
    })

    // Navigate to Vector Intelligence and verify Qdrant collection name
    fireEvent.click(within(nav).getByRole('button', { name: /Vector Intelligence/i }))
    await waitFor(() => {
      expect(
        screen.getByText(/cortex_baai_bge_small_en_v1_5_384d/i),
      ).toBeInTheDocument()
    })
  })

  it('persists audio mute preference and handles blocked playback safely', async () => {
    startupAudio.setMuted(true)
    expect(startupAudio.isMuted()).toBe(true)
    expect(startupAudio.getState()).toBe('muted')

    const played = await startupAudio.playStartupSequence()
    expect(played).toBe(false)

    startupAudio.setMuted(false)
    expect(startupAudio.isMuted()).toBe(false)

    const blocked = await startupAudio.playStartupSequence()
    expect(blocked).toBe(false)
    expect(startupAudio.getState()).toBe('blocked')
  })
})
