// 変更メモ一覧（docs/実装の順番.md項目11。誤りメモ一覧＝MistakeNotesScreenと同じ形）
import { ArrowLeft, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../hooks/useToast'
import { buildChangeNotesText, clearChangeNotes, deleteChangeNote, listChangeNotes } from '../lib/changeNotes'
import { db, type ChangeNoteRow, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import type { Card } from '../types/card'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Toast } from '../components/Toast'

interface ChangeNotesScreenProps {
  onBack: () => void
}

export function ChangeNotesScreen({ onBack }: ChangeNotesScreenProps) {
  const [notes, setNotes] = useState<ChangeNoteRow[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)
  const { message: toastMessage, showToast } = useToast()

  async function refreshNotes() {
    setNotes(await listChangeNotes())
  }

  useEffect(() => {
    void refreshNotes()
    void db.cards.toArray().then(setCards)
    void db.productMeta.toArray().then(setProducts)
    void db.ownedCounts.toArray().then(setOwnedCounts)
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

  const selectedCard = selectedCardId ? (cardsById.get(selectedCardId) ?? null) : null

  function handleOwnedCountChange(printingId: string, count: number) {
    setOwnedCounts((previous) => {
      const next = previous.filter((row) => row.printingId !== printingId)
      next.push({ printingId, count })
      return next
    })
  }

  async function handleDelete(id: string) {
    await deleteChangeNote(id)
    await refreshNotes()
  }

  async function handleCopyAll() {
    await navigator.clipboard.writeText(buildChangeNotesText(notes, cardsById))
    showToast('コピーしました')
  }

  async function handleClearAll() {
    setIsClearConfirmOpen(false)
    await clearChangeNotes()
    await refreshNotes()
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 bg-primary px-3 py-2 text-white">
        <button
          type="button"
          onClick={onBack}
          aria-label="設定に戻る"
          className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h2 className="text-sm font-bold">変更メモ一覧</h2>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <button
          type="button"
          onClick={() => void handleCopyAll()}
          disabled={notes.length === 0}
          className="rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          まとめてコピー
        </button>
        <button
          type="button"
          onClick={() => setIsClearConfirmOpen(true)}
          disabled={notes.length === 0}
          className="rounded-full border border-error px-4 py-2 text-xs font-bold text-error hover:bg-error/5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          すべて削除
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {notes.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-muted">
            メモはありません。カード詳細の「変更メモ」から追加できます
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {notes.map((note) => {
              const card = cardsById.get(note.cardId)
              return (
                <div
                  key={note.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-border bg-surface p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-xs text-text-muted">{note.cardId}</span>
                      {card ? (
                        <button
                          type="button"
                          onClick={() => setSelectedCardId(card.id)}
                          className="text-sm font-bold text-secondary hover:underline"
                        >
                          {card.name}
                        </button>
                      ) : (
                        <span className="text-sm font-bold text-text-muted">不明なカード</span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm text-text-main">{note.memo}</p>
                    <p className="mt-1 text-xs text-text-muted">
                      {new Date(note.createdAt).toLocaleDateString('ja-JP')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(note.id)}
                    aria-label="このメモを削除"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-sky-light hover:text-text-main"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {selectedCard && (
        <CardDetailDialog
          card={selectedCard}
          orderedCards={[selectedCard]}
          cardsById={cardsById}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onOwnedCountChange={handleOwnedCountChange}
          onSelectCard={setSelectedCardId}
          onTagClick={() => {}}
          onClose={() => setSelectedCardId(null)}
          onMistakeNoteSaved={showToast}
          onChangeNoteSaved={showToast}
        />
      )}

      {isClearConfirmOpen && (
        <ConfirmDialog
          message="変更メモをすべて削除しますか？"
          confirmLabel="すべて削除"
          tone="danger"
          onConfirm={() => void handleClearAll()}
          onCancel={() => setIsClearConfirmOpen(false)}
        />
      )}

      <Toast message={toastMessage} />
    </div>
  )
}
