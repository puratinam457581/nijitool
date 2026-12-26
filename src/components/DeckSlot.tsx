// デッキ欄の1枠（CONTENTS.md 5-07 要素05、DESIGN.md「空き枠」「Lvの重ね表示」「ルール違反のカード」）
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { OwnedMark } from '../lib/deckAnalysis'
import { getImageUrl } from '../lib/images'
import type { Card } from '../types/card'

interface DeckSlotProps {
  /** 空き枠なら null */
  card: Card | null
  printingImage?: string
  /** 空き枠に表示する番号（1〜） */
  slotNumber: number
  hasViolation?: boolean
  /** 所持の印（右下） */
  ownedMark?: OwnedMark
  /** 違反一覧から押されて、一時的に枠を強調する */
  highlighted?: boolean
  onClick?: () => void
  /** [PC] 右クリックで1枚減らす */
  onRemoveOne?: () => void
}

export const OWNED_MARK_LABEL = { exact: '持っている', other: '別のイラストを持っている' } as const

/** 所持の印。形は同じ丸で、色で見分ける */
export function OwnedMarkIcon({ mark, className = '' }: { mark: 'exact' | 'other'; className?: string }) {
  return (
    <span
      title={OWNED_MARK_LABEL[mark]}
      data-owned-mark={mark}
      className={`flex aspect-square items-center justify-center rounded-full border-2 border-white text-white shadow-[0_1px_4px_rgba(11,43,76,0.55)] ${
        mark === 'exact' ? 'bg-success' : 'bg-secondary'
      } ${className}`}
    >
      <Check className="size-[80%]" strokeWidth={4} aria-hidden="true" />
    </span>
  )
}

export function DeckSlot({ card, printingImage, slotNumber, hasViolation, ownedMark, highlighted, onClick, onRemoveOne }: DeckSlotProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!card || !printingImage) {
      setImageUrl(null)
      return
    }
    let cancelled = false
    void getImageUrl(printingImage, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [card, printingImage])

  if (!card) {
    return (
      <div
        className="flex items-center justify-center rounded-[4%] border border-dashed border-empty-slot-border bg-empty-slot"
        style={{ aspectRatio: '63 / 88' }}
      >
        <span className="font-display text-sm text-text-muted/50">{slotNumber}</span>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault()
        onRemoveOne?.()
      }}
      className="deck-slot group relative block w-full text-left"
      aria-label={`${card.name}の詳細を開く（右クリックで1枚減らす）${ownedMark ? `。${OWNED_MARK_LABEL[ownedMark]}` : ''}`}
    >
      <div
        className={`relative overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)] transition-transform group-hover:scale-[1.04] ${
          highlighted ? 'ring-2 ring-warning' : ''
        }`}
        style={{ aspectRatio: '63 / 88' }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-sky-light p-1 text-center text-xs font-bold text-text-main">
            {card.name}
          </div>
        )}

        {card.level !== undefined && (
          <span
            className="absolute left-0 top-0 flex items-center justify-center bg-primary font-display text-xs font-bold text-white"
            style={{
              width: '26%',
              aspectRatio: '1 / 1',
              clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)',
            }}
          >
            {card.level}
          </span>
        )}

        {hasViolation && (
          <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-warning text-[10px] font-bold text-white">
            !
          </span>
        )}

        {ownedMark && <OwnedMarkIcon mark={ownedMark} className="absolute bottom-[3%] right-[4%] w-[30%] max-w-6" />}
      </div>
    </button>
  )
}
