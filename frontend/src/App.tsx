import { useCallback, useEffect, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { startupAudio } from './audio/startupAudio'
import { SourcePreviewModal } from './components/common/SourcePreviewModal'
import { OpeningSequence } from './components/intro/OpeningSequence'
import { AppShell } from './components/layout/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { DocumentIntelligencePage } from './pages/DocumentIntelligencePage'
import { EmbeddingLabPage } from './pages/EmbeddingLabPage'
import { EvidenceSearchPage } from './pages/EvidenceSearchPage'
import { ResearchLibraryPage } from './pages/ResearchLibraryPage'
import { SettingsPage } from './pages/SettingsPage'
import { VectorIntelligencePage } from './pages/VectorIntelligencePage'
import { apiClient, ApiClientError } from './services/api'
import { useThemeMode } from './styles/theme'
import type {
  AudioState,
  DocumentMetadata,
  EvidenceChunk,
  HealthResponse,
  NavRoute,
  SearchHistoryEntry,
  SystemStats,
} from './types/cortex'

interface PreviewTarget {
  docId: string
  filename: string
  fileType: string
  pageNumber?: number | null
  passageText?: string | null
}

export function App() {
  const { theme, toggleTheme } = useThemeMode()
  const [showIntro, setShowIntro] = useState(true)
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard')
  const [audioState, setAudioState] = useState<AudioState>(() => startupAudio.getState())
  const [selectedInspectDocId, setSelectedInspectDocId] = useState<string | null>(null)
  const [pendingQuery, setPendingQuery] = useState<string | null>(null)
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null)

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [stats, setStats] = useState<SystemStats | null>(null)
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([])
  const [backendOnline, setBackendOnline] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isProbing, setIsProbing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const refreshTelemetry = useCallback(async (initial = false) => {
    if (initial) {
      setIsLoading(true)
    } else {
      setIsProbing(true)
    }

    try {
      const healthData = await apiClient.getHealth()
      setHealth(healthData)
      setBackendOnline(true)
      setErrorMessage(null)

      const [statsData, docsData, histData] = await Promise.all([
        apiClient.getStats(),
        apiClient.listDocuments(),
        apiClient.getSearchHistory(10),
      ])
      setStats(statsData)
      setDocuments(docsData.documents)
      setSearchHistory(histData.history)
    } catch (err) {
      setBackendOnline(false)
      setHealth(null)
      setStats(null)
      setDocuments([])
      setSearchHistory([])
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to connect to CORTEX backend.',
      )
    } finally {
      setIsLoading(false)
      setIsProbing(false)
    }
  }, [])

  useEffect(() => {
    const unsubscribe = startupAudio.subscribe(setAudioState)
    void refreshTelemetry(true)
    return () => {
      unsubscribe()
    }
  }, [refreshTelemetry])

  const handleToggleMute = () => {
    const nextMuted = !startupAudio.isMuted()
    startupAudio.setMuted(nextMuted)
    if (!nextMuted && showIntro) {
      void startupAudio.playStartupSequence(true)
    }
  }

  const handleInspectDocument = (docId: string) => {
    setSelectedInspectDocId(docId)
    setActiveRoute('intelligence')
  }

  const handleQuickSearch = (query: string) => {
    setPendingQuery(query)
    setActiveRoute('search')
  }

  const handleOpenDocSource = (doc: DocumentMetadata) => {
    setPreviewTarget({
      docId: doc.doc_id,
      filename: doc.filename,
      fileType: doc.file_type,
      pageNumber: 1,
    })
  }

  const handleOpenEvidenceSource = (hit: EvidenceChunk) => {
    setPreviewTarget({
      docId: hit.doc_id,
      filename: hit.filename,
      fileType: hit.file_type,
      pageNumber: hit.page_number,
      passageText: hit.text,
    })
  }

  const handleQueryExecuted = () => {
    void apiClient
      .getSearchHistory(10)
      .then((res) => setSearchHistory(res.history))
      .catch(() => {})
  }

  return (
    <MotionConfig reducedMotion="user">
      {showIntro && <OpeningSequence onComplete={() => setShowIntro(false)} />}

      <SourcePreviewModal
        docId={previewTarget?.docId ?? null}
        filename={previewTarget?.filename ?? ''}
        fileType={previewTarget?.fileType ?? ''}
        pageNumber={previewTarget?.pageNumber}
        passageText={previewTarget?.passageText}
        onClose={() => setPreviewTarget(null)}
      />

      <AppShell
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        health={health}
        backendOnline={backendOnline}
        isProbing={isProbing}
        onRefreshProbe={() => void refreshTelemetry(false)}
        audioState={audioState}
        onToggleMute={handleToggleMute}
        onReplayIntro={() => setShowIntro(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        documentCount={documents.length}
      >
        {activeRoute === 'dashboard' && (
          <DashboardPage
            health={health}
            stats={stats}
            documents={documents}
            searchHistory={searchHistory}
            backendOnline={backendOnline}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onRetryProbe={() => void refreshTelemetry(false)}
            onNavigate={setActiveRoute}
            onInspectDocument={handleInspectDocument}
            onOpenSourceModal={handleOpenDocSource}
            onQuickSearch={handleQuickSearch}
          />
        )}

        {activeRoute === 'library' && (
          <ResearchLibraryPage
            documents={documents}
            backendOnline={backendOnline}
            isLoading={isLoading}
            onRefresh={() => refreshTelemetry(false)}
            onInspectDocument={handleInspectDocument}
            onOpenSourceModal={handleOpenDocSource}
          />
        )}

        {activeRoute === 'intelligence' && (
          <DocumentIntelligencePage
            documents={documents}
            selectedDocId={selectedInspectDocId}
            onSelectDocId={setSelectedInspectDocId}
            backendOnline={backendOnline}
            onNavigate={setActiveRoute}
          />
        )}

        {activeRoute === 'embeddings' && (
          <EmbeddingLabPage
            backendOnline={backendOnline}
            onRefresh={() => refreshTelemetry(false)}
          />
        )}

        {activeRoute === 'search' && (
          <EvidenceSearchPage
            documents={documents}
            searchHistory={searchHistory}
            initialQuery={pendingQuery}
            onClearInitialQuery={() => setPendingQuery(null)}
            backendOnline={backendOnline}
            onRetryProbe={() => void refreshTelemetry(false)}
            onQueryExecuted={handleQueryExecuted}
            onOpenEvidenceSource={handleOpenEvidenceSource}
          />
        )}

        {activeRoute === 'vectors' && (
          <VectorIntelligencePage
            backendOnline={backendOnline}
            onRefresh={() => refreshTelemetry(false)}
          />
        )}

        {activeRoute === 'settings' && (
          <SettingsPage
            health={health}
            backendOnline={backendOnline}
            audioState={audioState}
            onToggleMute={handleToggleMute}
            onReplayIntro={() => setShowIntro(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
            onNavigate={setActiveRoute}
          />
        )}
      </AppShell>
    </MotionConfig>
  )
}

export default App
