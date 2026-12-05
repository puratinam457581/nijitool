// CONTENTS.md 5-03 ダイアログ：カード詳細
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { getAdjacentCard } from '../lib/cardNavigation'
import { TYPE_LABEL } from '../lib/cardLabels'
import { getImageUrl } from '../lib/images'
import { setOwnedCount } from '../lib/ownedCounts'
import type { ProductMetaRow } from '../lib/db'
import type { Card } from '../types/card'
import { CardThumbnail } from './CardThumbnail'
import { ClassBadge } from './ClassBadge'
import { ColorDots } from './ColorDots'
import { Dialog } from './Dialog'
import { EffectText } from './EffectText'
import { Rarity } from './Rarity'
import { Stepper } from './Stepper'

interface CardDetailDialogProps {
  card: Card
  orderedCards: Card[]
  cardsById: Map<string, Card>
  productNameById: Map<string, ProductMetaRow>
  ownedCountByPrintingId: Map<string, number>
  onOwnedCountChange: (printingId: string, count: number) => void
  onSelectCard: (cardId: string) => void
  onTagClick: (tag: string) => void
  onClose: () => void
}

export function CardDetailDialog({
  card,
  orderedCards,
  cardsById,
  productNameById,
  ownedCountByPrintingId,
  onOwnedCountChange,
  onSelectCard,
  onTagClick,
  onClose,
}: CardDetailDialogProps) {
  const [selectedPrintingId, setSelectedPrintingId] = useState(card.printings[0].printingId)
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    setSelectedPrintingId(card.printings[0].printingId)
  }, [card.id])

  const selectedPrinting = card.printings.find((p) => p.printingId === selectedPrintingId) ?? card.printings[0]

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

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft' && prevCard) onSelectCard(prevCard.id)
      if (event.key === 'ArrowRight' && nextCard) onSelectCard(nextCard.id)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [prevCard, nextCard, onSelectCard])

  function sumOwned(target: Card): number {
    return target.printings.reduce((sum, printing) => sum + (ownedCountByPrintingId.get(printing.printingId) ?? 0), 0)
  }

  const totalOwned = sumOwned(card)
  const relatedCards = card.relatedLivers.map((id) => cardsById.get(id)).filter((c): c is Card => c !== undefined)
  const productNames = card.products.map((id) => productNameById.get(id)?.name ?? id).join('、')

  return (
    <Dialog ariaLabel={`${card.name}のカード詳細`} onClose={onClose} maxWidthPx={880}>
      <div className="flex flex-col gap-6 p-6 sm:flex-row">
        <div className="flex flex-col items-center gap-3 sm:w-[280px] sm:shrink-0">
          <div
            className="relative w-full overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)]"
            style={{ aspectRatio: '63 / 88' }}
          >
            {imageUrl ? (
              <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-sky-light text-sm text-text-muted">
                画像なし
              </div>
            )}
          </div>

          {card.printings.length > 1 && (
            <div className="flex flex-wrap justify-center gap-2">
              {card.printings.map((printing) => (
                <button
                  key={printing.printingId}
                  type="button"
                  onClick={() => setSelectedPrintingId(printing.printingId)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    printing.printingId === selectedPrintingId
                      ? 'border-primary bg-primary text-white'
                      : 'border-border text-text-muted'
                  }`}
                >
                  <Rarity rarity={printing.rarity} />
                </button>
              ))}
            </div>
          )}

          <div className="flex w-full items-center justify-between">
            <button
              type="button"
              disabled={!prevCard}
              onClick={() => prevCard && onSelectCard(prevCard.id)}
              aria-label="前のカード"
              className="flex size-10 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              disabled={!nextCard}
              onClick={() => nextCard && onSelectCard(nextCard.id)}
              aria-label="次のカード"
              className="flex size-10 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-text-main">{card.name}</h2>

          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <DetailRow label="種類">{TYPE_LABEL[card.type]}</DetailRow>
            <DetailRow label="クラス">
              <ClassBadge cardClass={card.class} />
            </DetailRow>
            {card.level !== undefined && <DetailRow label="Lv">{`Lv${card.level}`}</DetailRow>}
            {card.power !== undefined && <DetailRow label="パワー">{card.power.toLocaleString()}</DetailRow>}
            <DetailRow label="色">
              <ColorDots colors={card.colors} size="lg" />
            </DetailRow>
            {card.triggerColors.length > 0 && (
              <DetailRow label="トリガー色">
                <ColorDots colors={card.triggerColors} size="lg" />
              </DetailRow>
            )}
            {card.tags.length > 0 && (
              <DetailRow label="タグ">
                <div className="flex flex-wrap gap-1.5">
                  {card.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onTagClick(tag)}
                      className="rounded-full border border-secondary px-2 py-0.5 text-xs font-bold text-secondary hover:bg-sky-light"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </DetailRow>
            )}
            {card.limited && <DetailRow label="限定">あり</DetailRow>}
            {card.irisOne && <DetailRow label="IRIS ONE">あり</DetailRow>}
            {card.keywords.length > 0 && <DetailRow label="キーワード能力">{card.keywords.join('、')}</DetailRow>}
          </dl>

          <div className="mt-4">
            <EffectText text={card.text} />
          </div>

          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <DetailRow label="カード番号">{card.id}</DetailRow>
            <DetailRow label="レアリティ">
              <Rarity rarity={selectedPrinting.rarity} />
            </DetailRow>
            <DetailRow label="収録商品">{productNames}</DetailRow>
          </dl>

          <div className="mt-6 border-t border-border pt-4">
            <h3 className="text-sm font-bold text-text-muted">所持枚数</h3>
            <div className="mt-2 flex flex-col gap-2">
              {card.printings.map((printing) => (
                <div key={printing.printingId} className="flex items-center justify-between">
                  <span className="text-sm text-text-main">
                    <Rarity rarity={printing.rarity} />
                  </span>
                  <Stepper
                    label={printing.rarity}
                    value={ownedCountByPrintingId.get(printing.printingId) ?? 0}
                    onChange={(value) => {
                      onOwnedCountChange(printing.printingId, value)
                      void setOwnedCount(printing.printingId, value)
                    }}
                  />
                </div>
              ))}
            </div>
            <p className="mt-2 text-right font-display font-bold text-primary">合計 ×{totalOwned}</p>
          </div>

          {relatedCards.length > 0 && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-text-muted">関連カード</h3>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
                {relatedCards.map((relatedCard) => (
                  <CardThumbnail
                    key={relatedCard.id}
                    card={relatedCard}
                    printing={relatedCard.printings[0]}
                    ownedCount={sumOwned(relatedCard)}
                    onClick={() => onSelectCard(relatedCard.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <dt className="w-24 shrink-0 text-text-muted">{label}</dt>
      <dd className="text-text-main">{children}</dd>
    </div>
  )
}
