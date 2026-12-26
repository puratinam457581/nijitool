// CONTENTS.md 5-06 画面：デッキ一覧
import { useEffect, useMemo, useState } from 'react'
import { liveQuery } from 'dexie'
import { Heart } from 'lucide-react'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { db, type OwnedCountRow } from '../lib/db'
import { deleteDeck, duplicateDeck, renameDeck, sortDecks, type DeckSortOrder } from '../lib/decks'
import { setDeckFavorite } from '../lib/favorites'
import { checkDeck } from '../lib/ruleCheck'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DeckCard } from '../components/DeckCard'
import { ImportDeckDialog } from '../components/ImportDeckDialog'
import { Segmented } from '../components/Segmented'

const SORT_LABEL: Record<DeckSortOrder, string> = {
  updatedAt: '更新日順',
  name: '名前順',
  createdAt: '作成日順',
}

interface DeckListScreenProps {
  onOpenDeck: (deckId: string) => void
  onStartCreateDeck: () => void
  onImportDeck: (deckId: string) => void
}

export function DeckListScreen({ onOpenDeck, onStartCreateDeck, onImportDeck }: DeckListScreenProps) {
  const [decks, setDecks] = useState<Deck[] | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [sortOrder, setSortOrder] = useState<DeckSortOrder>('updatedAt')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Deck | null>(null)

  useEffect(() => {
    const subscription = liveQuery(() => Promise.all([db.decks.toArray(), db.cards.toArray(), db.ownedCounts.toArray()]))
      .subscribe(([deckRows, cardRows, ownedRows]) => {
        setDecks(deckRows)
        setCards(cardRows)
        setOwnedCounts(ownedRows)
      })
    return () => subscription.unsubscribe()
  }, [])

  const cardsById = useMemo(() => {
    const map = new Map<string, Card>()
    for (const card of cards) map.set(card.id, card)
    return map
  }, [cards])

  const ownedCountByPrintingId = useMemo(
    () => new Map(ownedCounts.map((row) => [row.printingId, row.count])),
    [ownedCounts],
  )

  const sortedDecks = useMemo(() => (decks ? sortDecks(decks, sortOrder) : []), [decks, sortOrder])

  const shownDecks = favoriteOnly ? sortedDecks.filter((deck) => deck.favorite) : sortedDecks

  async function handleDuplicate(deck: Deck) {
    await duplicateDeck(deck)
  }

  async function handleRename(deckId: string, name: string) {
    setRenamingDeckId(null)
    const trimmed = name.trim()
    if (trimmed) await renameDeck(deckId, trimmed)
  }

  async function handleDelete() {
    if (!deleteTarget) return
    await deleteDeck(deleteTarget.id)
    setDeleteTarget(null)
  }

  if (decks === null) {
    return <ScreenSkeleton />
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {sortedDecks.length > 0 && <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pt-5">
        <h1 className="mr-auto text-xl font-bold text-primary">デッキ一覧 <span className="text-sm text-text-muted">{sortedDecks.length}件</span></h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onStartCreateDeck}
            className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:brightness-110"
          >
            新しいデッキ
          </button>
          <button
            type="button"
            onClick={() => setIsImportDialogOpen(true)}
            className="rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary"
          >
            読み込む
          </button>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => setFavoriteOnly((only) => !only)}
            aria-pressed={favoriteOnly}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-bold ${
              favoriteOnly ? 'border-primary bg-primary text-white' : 'border-border text-text-main hover:border-secondary'
            }`}
          >
            <Heart className="size-4" fill={favoriteOnly ? 'currentColor' : 'none'} />
            お気に入りのみ
          </button>
          <Segmented
            value={sortOrder}
            options={(['updatedAt', 'name', 'createdAt'] satisfies DeckSortOrder[]).map((order) => ({
              value: order,
              label: SORT_LABEL[order],
            }))}
            onChange={setSortOrder}
          />
        </div>
      </div>}

      <div className="flex-1 overflow-y-auto p-4">
        {sortedDecks.length === 0 ? (
          <div className="mx-auto mt-8 flex max-w-md flex-col items-center gap-5 rounded-2xl border border-border bg-surface py-14 text-text-muted">
            <h1 className="text-xl font-bold text-primary">デッキ一覧</h1>
            <p>まだデッキがありません</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onStartCreateDeck}
                className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:brightness-110"
              >
                新しいデッキ
              </button>
              <button
                type="button"
                onClick={() => setIsImportDialogOpen(true)}
                className="rounded-full border border-border px-5 py-2 text-sm font-bold text-text-main hover:border-secondary"
              >
                読み込む
              </button>
            </div>
          </div>
        ) : shownDecks.length === 0 ? (
          <p className="mt-8 text-center text-sm text-text-muted">お気に入りのデッキはありません。デッキの「…」から登録できます。</p>
        ) : (
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shownDecks.map((deck) => (
              <DeckCard
                key={deck.id}
                deck={deck}
                channel={deck.channelId ? (cardsById.get(deck.channelId) ?? null) : null}
                cardsById={cardsById}
                ownedCountByPrintingId={ownedCountByPrintingId}
                violationCount={checkDeck(deck, cards).length}
                isRenaming={renamingDeckId === deck.id}
                onOpen={() => onOpenDeck(deck.id)}
                onStartRename={() => setRenamingDeckId(deck.id)}
                onToggleFavorite={() => void setDeckFavorite(deck.id, !deck.favorite)}
                onCommitRename={(name) => void handleRename(deck.id, name)}
                onCancelRename={() => setRenamingDeckId(null)}
                onDuplicate={() => void handleDuplicate(deck)}
                onDelete={() => setDeleteTarget(deck)}
              />
            ))}
          </div>
        )}
      </div>

      {isImportDialogOpen && (
        <ImportDeckDialog
          cardsById={cardsById}
          onImported={(deckId) => {
            setIsImportDialogOpen(false)
            onImportDeck(deckId)
          }}
          onClose={() => setIsImportDialogOpen(false)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          message={`「${deleteTarget.name}」を削除します。同期を使っている場合は他の端末にも削除が反映されます。`}
          confirmLabel="削除"
          tone="danger"
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}
