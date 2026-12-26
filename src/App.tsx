import { lazy, Suspense, useEffect, useState } from 'react'
import { BackupReminderBanner } from './components/BackupReminderBanner'
import { ScreenSkeleton } from './components/ScreenSkeleton'
import { GlobalNavHeader, type NavTab } from './components/GlobalNav'
import { Toast } from './components/Toast'
import { useCardDataBootstrap } from './hooks/useCardDataBootstrap'
import { useToast } from './hooks/useToast'
import { SettingsProvider } from './lib/settingsContext'
import { startDeckSync } from './lib/deckSyncController'
import { CardListScreen } from './screens/CardListScreen'
import { ChangeNotesScreen } from './screens/ChangeNotesScreen'
import { ChannelSelectScreen } from './screens/ChannelSelectScreen'
import { DeckEditScreen } from './screens/DeckEditScreen'
import { DeckListScreen } from './screens/DeckListScreen'
import { GuideScreen } from './screens/GuideScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LoadingErrorScreen, LoadingScreen } from './screens/LoadingScreen'
import { MistakeNotesScreen } from './screens/MistakeNotesScreen'
import { PasswordScreen } from './screens/PasswordScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SellMemoScreen } from './screens/SellMemoScreen'
import { ShoppingMemoScreen } from './screens/ShoppingMemoScreen'

type Tab = NavTab
const BattleScreen = lazy(() => import('./screens/BattleScreen').then((module) => ({ default: module.BattleScreen })))

function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  )
}

function AppContent() {
  const { state, submitPassword, retry, useLocalData } = useCardDataBootstrap()
  const [tab, setTab] = useState<Tab>('home')
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null)
  const [isCreatingDeck, setIsCreatingDeck] = useState(false)
  const [isMistakeNotesOpen, setIsMistakeNotesOpen] = useState(false)
  const [isChangeNotesOpen, setIsChangeNotesOpen] = useState(false)
  const [pendingDeckCode, setPendingDeckCode] = useState<string | null>(null)
  const { message: toastMessage, showToast } = useToast()

  useEffect(() => {
    if (state.phase === 'ready' && import.meta.env.VITE_GOOGLE_CLIENT_ID
      && !new URLSearchParams(window.location.search).has('sync-setup')) return startDeckSync()
  }, [state.phase])

  function handleDeckImported(deckId: string) {
    showToast('デッキを保存しました')
    setEditingDeckId(deckId)
  }

  // 仕様_デッキコード.md: URL `#deck=コード` を開いたときの自動読み込み。
  // 小窓を開いたらURLからハッシュを取り除く（再読み込みで二度開かないため）
  useEffect(() => {
    if (state.phase !== 'ready') return
    const match = window.location.hash.match(/^#deck=(.+)$/)
    if (!match) return
    setPendingDeckCode(match[1])
    history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [state.phase])

  switch (state.phase) {
    case 'checking':
      return <ScreenSkeleton />
    case 'password':
      return (
        <PasswordScreen
          reason={state.reason}
          passwordError={state.passwordError}
          onSubmit={submitPassword}
        />
      )
    case 'loading':
      return <LoadingScreen progress={state.progress} />
    case 'error':
      return (
        <LoadingErrorScreen
          message={state.message}
          canUsePrevious={state.canUsePrevious}
          onRetry={retry}
          onUsePrevious={useLocalData}
        />
      )
    case 'ready': {
      // CONTENTS.md 1-4: ナビ・バックアップの帯・トーストはパスワード入力・読み込み中以外の全画面に共通
      function handleNavigate(next: Tab) {
        setEditingDeckId(null)
        setIsCreatingDeck(false)
        setIsMistakeNotesOpen(false)
        setIsChangeNotesOpen(false)
        setTab(next)
      }

      const mainContent = isCreatingDeck ? (
        <ChannelSelectScreen
          onCreated={(deckId) => {
            setIsCreatingDeck(false)
            setEditingDeckId(deckId)
          }}
          onCancel={() => setIsCreatingDeck(false)}
        />
      ) : editingDeckId ? (
        <DeckEditScreen deckId={editingDeckId} onBack={() => setEditingDeckId(null)} />
      ) : isMistakeNotesOpen ? (
        <MistakeNotesScreen onBack={() => setIsMistakeNotesOpen(false)} />
      ) : isChangeNotesOpen ? (
        <ChangeNotesScreen onBack={() => setIsChangeNotesOpen(false)} />
      ) : (
        <>
          {tab === 'home' && (
            <HomeScreen
              onNavigate={setTab}
              onOpenDeck={setEditingDeckId}
              onStartCreateDeck={() => setIsCreatingDeck(true)}
              pendingDeckCode={pendingDeckCode}
              onPendingDeckCodeConsumed={() => setPendingDeckCode(null)}
            />
          )}
          {tab === 'cards' && <CardListScreen onShowToast={showToast} />}
          {tab === 'decks' && (
            <DeckListScreen
              onOpenDeck={setEditingDeckId}
              onStartCreateDeck={() => setIsCreatingDeck(true)}
              onImportDeck={handleDeckImported}
            />
          )}
          {tab === 'memo' && <ShoppingMemoScreen />}
          {tab === 'sell' && <SellMemoScreen />}
          {tab === 'battle' && <Suspense fallback={<ScreenSkeleton />}><BattleScreen /></Suspense>}
          {tab === 'guide' && <GuideScreen />}
          {tab === 'settings' && (
            <SettingsScreen
              onBackupExported={() => showToast('バックアップを書き出しました')}
              onOpenMistakeNotes={() => setIsMistakeNotesOpen(true)}
              onOpenChangeNotes={() => setIsChangeNotesOpen(true)}
              onOpenGuide={() => setTab('guide')}
            />
          )}
        </>
      )

      return (
        <div className="flex h-dvh flex-col">
          <BackupReminderBanner />
          <GlobalNavHeader active={tab} onNavigate={handleNavigate} />
          <div className="workspace min-h-0 flex-1 pb-[env(safe-area-inset-bottom)]">{mainContent}</div>
          <Toast message={toastMessage} />
        </div>
      )
    }
  }
}

export default App
