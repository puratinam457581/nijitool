// CONTENTS.md 5-06 画面：デッキ一覧
import { useEffect, useMemo, useState } from 'react'
import { db, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import {
  createDeck,
  deleteDeck,
  duplicateDeck,
  renameDeck,
  sortDecks,
  type DeckSortOrder,
} from '../lib/decks'
import { checkDeck } from '../lib/ruleCheck'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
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
  onImportDeck: (deckId: string) => void
  /** 誤りメモ保存時のトースト表示用。省略可 */
  onShowToast?: (message: string) => void
}

export function DeckListScreen({ onOpenDeck, onImportDeck, onShowToast }: DeckListScreenProps) {
  const [decks, setDecks] = useState<Deck[] | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [sortOrder, setSortOrder] = useState<DeckSortOrder>('updatedAt')
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Deck | null>(null)
  const [selectedChannelCardId, setSelectedChannelCardId] = useState<string | null>(null)

  useEffect(() => {
    void Promise.all([db.decks.toArray(), db.cards.toArray(), db.productMeta.toArray(), db.ownedCounts.toArray()]).then(
      ([deckRows, cardRows, productRows, ownedRows]) => {
        setDecks(deckRows)
        setCards(cardRows)
        setProducts(productRows)
        setOwnedCounts(ownedRows)
      },
    )
  }, [])

  const cardsById = useMemo(() => {
    const map = new Map<string, Card>()
    for (const card of cards) map.set(card.id, card)
    return map
  }, [cards])

  const productNameById = useMemo(() => {
    const map = new Map<string, ProductMetaRow>()
    for (const product of products) map.set(product.id, product)
    return map
  }, [products])

  const ownedCountByPrintingId = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of ownedCounts) map.set(row.printingId, row.count)
    return map
  }, [ownedCounts])

  const channels = useMemo(() => cards.filter((card) => card.type === 'channel'), [cards])
  const sortedDecks = useMemo(() => (decks ? sortDecks(decks, sortOrder) : []), [decks, sortOrder])
  const selectedChannelCard = selectedChannelCardId ? (cardsById.get(selectedChannelCardId) ?? null) : null

  function handleOwnedCountChange(printingId: string, count: number) {
    setOwnedCounts((previous) => {
      const next = previous.filter((row) => row.printingId !== printingId)
      next.push({ printingId, count })
      return next
    })
  }

  async function refreshDecks() {
    setDecks(await db.decks.toArray())
  }

  async function handleCreate(channelId: string | null) {
    await createDeck(channelId)
    setIsChannelDialogOpen(false)
    await refreshDecks()
  }

  async function handleDuplicate(deck: Deck) {
    await duplicateDeck(deck)
    await refreshDecks()
  }

  async function handleRename(deckId: string, name: string) {
    setRenamingDeckId(null)
    const trimmed = name.trim()
    if (trimmed) await renameDeck(deckId, trimmed)
    await refreshDecks()
  }

  async function handleDelete() {
    if (!deleteTarget) return
    await deleteDeck(deleteTarget.id)
    setDeleteTarget(null)
    await refreshDecks()
  }

  if (decks === null) {
    return <p className="p-6 text-text-muted">読み込み中…</p>
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-3 sm:px-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setIsChannelDialogOpen(true)}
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

        {sortedDecks.length > 0 && (
          <Segmented
            value={sortOrder}
            options={(['updatedAt', 'name', 'createdAt'] satisfies DeckSortOrder[]).map((order) => ({
              value: order,
              label: SORT_LABEL[order],
            }))}
            onChange={setSortOrder}
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {sortedDecks.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-text-muted">
            <p>まだデッキがありません</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsChannelDialogOpen(true)}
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
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sortedDecks.map((deck) => (
              <DeckCard
                key={deck.id}
                deck={deck}
                channel={deck.channelId ? (cardsById.get(deck.channelId) ?? null) : null}
                violationCount={checkDeck(deck, cards).length}
                isRenaming={renamingDeckId === deck.id}
                onOpen={() => onOpenDeck(deck.id)}
                onStartRename={() => setRenamingDeckId(deck.id)}
                onCommitRename={(name) => void handleRename(deck.id, name)}
                onCancelRename={() => setRenamingDeckId(null)}
                onDuplicate={() => void handleDuplicate(deck)}
                onDelete={() => setDeleteTarget(deck)}
              />
            ))}
          </div>
        )}
      </div>

      {isChannelDialogOpen && (
        <ChannelSelectDialog
          channels={channels}
          onSelect={(channelId) => void handleCreate(channelId)}
          onViewDetail={(cardId) => setSelectedChannelCardId(cardId)}
          onClose={() => setIsChannelDialogOpen(false)}
        />
      )}

      {selectedChannelCard && (
        <CardDetailDialog
          card={selectedChannelCard}
          orderedCards={channels}
          cardsById={cardsById}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onOwnedCountChange={handleOwnedCountChange}
          onSelectCard={setSelectedChannelCardId}
          onTagClick={() => {}}
          onClose={() => setSelectedChannelCardId(null)}
          onMistakeNoteSaved={onShowToast}
          onChangeNoteSaved={onShowToast}
        />
      )}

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
          message={`「${deleteTarget.name}」を削除します。よろしいですか？`}
          confirmLabel="削除"
          tone="danger"
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}
