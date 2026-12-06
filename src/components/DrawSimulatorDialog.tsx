// 試し引き（docs/実装の順番.md項目12）。デッキの50枚をシャッフルして1枚ずつ引く簡易シミュレーター
import { Shuffle } from 'lucide-react'
import { useState } from 'react'
import { expandDeckCards, shuffle, type DrawableCard } from '../lib/drawSimulator'
import type { Card } from '../types/card'
import type { DeckCardEntry } from '../types/deck'
import { CardThumbnail } from './CardThumbnail'
import { Dialog } from './Dialog'

interface DrawSimulatorDialogProps {
  cards: DeckCardEntry[]
  cardsById: Map<string, Card>
  ownedCountByPrintingId: Map<string, number>
  onSelectCard: (cardId: string) => void
  onClose: () => void
}

export function DrawSimulatorDialog({ cards, cardsById, ownedCountByPrintingId, onSelectCard, onClose }: DrawSimulatorDialogProps) {
  const [deckQueue, setDeckQueue] = useState<DrawableCard[]>(() => shuffle(expandDeckCards(cards)))
  const [hand, setHand] = useState<DrawableCard[]>([])

  function handleDraw(count: number) {
    if (deckQueue.length === 0) return
    const drawn = deckQueue.slice(0, count)
    setDeckQueue((previous) => previous.slice(count))
    setHand((previous) => [...previous, ...drawn])
  }

  function handleReshuffle() {
    setDeckQueue(shuffle(expandDeckCards(cards)))
    setHand([])
  }

  return (
    <Dialog ariaLabel="試し引き" onClose={onClose} maxWidthPx={640}>
      <div className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-bold text-text-main">試し引き</h2>
          <p className="mt-1 text-xs text-text-muted">
            デッキ{cards.reduce((sum, entry) => sum + entry.count, 0)}枚をシャッフルして、1枚ずつ引いてみる簡易シミュレーターです
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleDraw(5)}
            disabled={deckQueue.length === 0}
            className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            5枚引く
          </button>
          <button
            type="button"
            onClick={() => handleDraw(7)}
            disabled={deckQueue.length === 0}
            className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            7枚引く
          </button>
          <button
            type="button"
            onClick={() => handleDraw(1)}
            disabled={deckQueue.length === 0}
            className="rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary disabled:cursor-not-allowed disabled:opacity-50"
          >
            1枚引く
          </button>
          <button
            type="button"
            onClick={handleReshuffle}
            className="flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary"
          >
            <Shuffle className="size-4" />
            シャッフルし直す
          </button>
          <span className="text-xs text-text-muted">残り{deckQueue.length}枚</span>
        </div>

        {hand.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-muted">まだ引いていません</p>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {hand.map((drawn, index) => {
              const card = cardsById.get(drawn.cardId)
              const printing = card?.printings.find((p) => p.printingId === drawn.printingId)
              if (!card || !printing) {
                return (
                  <div key={index} className="flex items-center justify-center rounded-[4%] bg-sky-light p-2 text-center text-xs text-text-muted" style={{ aspectRatio: '63 / 88' }}>
                    不明なカード
                  </div>
                )
              }
              return (
                <CardThumbnail
                  key={index}
                  card={card}
                  printing={printing}
                  ownedCount={ownedCountByPrintingId.get(drawn.printingId) ?? 0}
                  onClick={() => onSelectCard(card.id)}
                />
              )
            })}
          </div>
        )}
      </div>
    </Dialog>
  )
}
