import { useState } from 'react'
import { CenteredPanel } from './components/CenteredPanel'
import { Logo } from './components/Logo'
import { Toast } from './components/Toast'
import { useCardDataBootstrap } from './hooks/useCardDataBootstrap'
import { useToast } from './hooks/useToast'
import { CardListScreen } from './screens/CardListScreen'
import { DeckEditScreen } from './screens/DeckEditScreen'
import { DeckListScreen } from './screens/DeckListScreen'
import { LoadingErrorScreen, LoadingScreen } from './screens/LoadingScreen'
import { MistakeNotesScreen } from './screens/MistakeNotesScreen'
import { PasswordScreen } from './screens/PasswordScreen'
import { SettingsScreen } from './screens/SettingsScreen'

// 本来のナビ（CONTENTS.md 5-01、HOME/CARDS/DECKS/対戦/使い方の5項目）はトップ画面と合わせて後で作る。
// ここでは CARDS/DECKS/SETTINGS を切り替えるだけの仮のタブにしている。
type Tab = 'cards' | 'decks' | 'settings'

function App() {
  const { state, submitPassword, retry, useLocalData } = useCardDataBootstrap()
  const [tab, setTab] = useState<Tab>('cards')
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null)
  const [isMistakeNotesOpen, setIsMistakeNotesOpen] = useState(false)
  const { message: toastMessage, showToast } = useToast()

  function handleDeckImported(deckId: string) {
    showToast('デッキを保存しました')
    setEditingDeckId(deckId)
  }

  switch (state.phase) {
    case 'checking':
      return (
        <CenteredPanel>
          <div className="flex flex-col items-center">
            <Logo />
          </div>
        </CenteredPanel>
      )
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
    case 'ready':
      if (editingDeckId) {
        return (
          <div className="h-screen">
            <DeckEditScreen deckId={editingDeckId} onBack={() => setEditingDeckId(null)} />
            <Toast message={toastMessage} />
          </div>
        )
      }
      if (isMistakeNotesOpen) {
        return (
          <div className="h-screen">
            <MistakeNotesScreen onBack={() => setIsMistakeNotesOpen(false)} />
          </div>
        )
      }
      return (
        <div className="flex h-screen flex-col">
          <div className="flex gap-1 border-b border-border bg-surface px-3 pt-2">
            {(['cards', 'decks', 'settings'] satisfies Tab[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={`rounded-t-md px-4 py-2 text-sm font-bold ${
                  tab === value ? 'border-b-2 border-primary text-primary' : 'text-text-muted hover:text-text-main'
                }`}
              >
                {value === 'cards' ? 'CARDS' : value === 'decks' ? 'DECKS' : 'SETTINGS'}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {tab === 'cards' && <CardListScreen onShowToast={showToast} />}
            {tab === 'decks' && (
              <DeckListScreen onOpenDeck={setEditingDeckId} onImportDeck={handleDeckImported} onShowToast={showToast} />
            )}
            {tab === 'settings' && (
              <SettingsScreen
                onBackupExported={() => showToast('バックアップを書き出しました')}
                onOpenMistakeNotes={() => setIsMistakeNotesOpen(true)}
              />
            )}
          </div>
          <Toast message={toastMessage} />
        </div>
      )
  }
}

export default App
