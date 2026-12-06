// CONTENTS.md 5-16 ダイアログ：かんたん追加。デッキ編成の候補・デッキ内カードを、画像の横の操作で素早く増減する軽い小窓
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getAdjacentCard } from '../lib/cardNavigation'
import { printingDisplayLabel } from '../lib/cardLabels'
import { getImageUrl } from '../lib/images'
import type { Card } from '../types/card'
import type { DeckContext } from './CardDetailDialog'
import { Dialog } from './Dialog'
import { Rarity } from './Rarity'
import { Stepper } from './Stepper'

interface QuickAddPanelProps {
  card: Card
  orderedCards: Card[]
  deckContext: DeckContext
  onSelectCard: (cardId: string) => void
  onMoreDetail: () => void
  onClose: () => void
}

export function QuickAddPanel({ card, orderedCards, deckContext, onSelectCard, onMoreDetail, onClose }: QuickAddPanelProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const selectedPrinting =
    card.printings.find((p) => p.printingId === deckContext.printingId) ?? card.printings[0]

  useEffect(() => {
    let cancelled = false
    setImageUrl(null)
    void getImageUrl(selectedPrinting.image, 'large').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [selectedPrinting.image])

  const prevCard = getAdjacentCard(orderedCards, card.id, 'prev')
  const nextCard = getAdjacentCard(orderedCards, card.id, 'next')

  // キーボード操作の充実（docs/実装の順番.md項目13）。カード詳細（CardDetailDialog）と同じ←→での前後移動
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft' && prevCard) onSelectCard(prevCard.id)
      if (event.key === 'ArrowRight' && nextCard) onSelectCard(nextCard.id)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [prevCard, nextCard, onSelectCard])

  return (
    <Dialog ariaLabel={`${card.name}をかんたん追加`} onClose={onClose} maxWidthPx={480}>
      <div className="flex gap-4 p-4 sm:p-5">
        <div className="w-[38%] shrink-0 sm:w-[160px]">
          <div
            className="relative w-full overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)]"
            style={{ aspectRatio: '63 / 88' }}
          >
            {imageUrl ? (
              <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-sky-light text-xs text-text-muted">
                画像なし
              </div>
            )}
          </div>

          {card.printings.length > 1 && (
            <div className="mt-2 flex flex-wrap justify-center gap-1">
              {card.printings.map((printing) => (
                <button
                  key={printing.printingId}
                  type="button"
                  onClick={() => deckContext.onPrintingChange(printing.printingId)}
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                    printing.printingId === selectedPrinting.printingId
                      ? 'border-primary bg-primary text-white'
                      : 'border-border text-text-muted'
                  }`}
                >
                  <Rarity rarity={printingDisplayLabel(printing)} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-base font-bold text-text-main">{card.name}</h2>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={!prevCard}
                  onClick={() => prevCard && onSelectCard(prevCard.id)}
                  aria-label="前のカード"
                  className="flex size-7 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  disabled={!nextCard}
                  onClick={() => nextCard && onSelectCard(nextCard.id)}
                  aria-label="次のカード"
                  className="flex size-7 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm text-text-main">
                デッキ内 {deckContext.count}/{deckContext.limit}枚
              </span>
              <Stepper label="デッキ内" value={deckContext.count} max={deckContext.limit} onChange={deckContext.onChange} />
            </div>
          </div>

          <button
            type="button"
            onClick={onMoreDetail}
            className="mt-4 self-start text-sm font-bold text-secondary hover:underline"
          >
            もっと詳しく
          </button>
        </div>
      </div>
    </Dialog>
  )
}
