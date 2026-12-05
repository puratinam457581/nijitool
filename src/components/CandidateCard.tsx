// 候補カード（CONTENTS.md 5-07 要素12、DESIGN.md「デッキ内の枚数（候補カード）」「入れられないカード（候補）」）
import { useEffect, useState } from 'react'
import { getImageUrl } from '../lib/images'
import type { Card } from '../types/card'

interface CandidateCardProps {
  card: Card
  printingImage: string
  deckCount: number
  copyLimit: number
  disabled: boolean
  onClick?: () => void
  /** [PC] 右クリックで1枚追加 */
  onAddOne?: () => void
}

export function CandidateCard({ card, printingImage, deckCount, copyLimit, disabled, onClick, onAddOne }: CandidateCardProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setImageUrl(null)
    void getImageUrl(printingImage, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [printingImage])

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault()
        if (!disabled) onAddOne?.()
      }}
      className={`group relative block w-full text-left ${disabled ? 'opacity-40' : ''}`}
      aria-label={`${card.name}の詳細を開く（右クリックで1枚追加）`}
    >
      <div
        className="relative overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)] transition-transform group-hover:scale-[1.04]"
        style={{ aspectRatio: '63 / 88' }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-sky-light p-1 text-center text-xs font-bold text-text-main">
            {card.name}
          </div>
        )}

        {deckCount > 0 && (
          <span
            className="absolute bottom-0 left-0 bg-secondary/90 px-1.5 py-0.5 font-display text-xs font-bold text-white"
            style={{ clipPath: 'polygon(6px 0, 100% 0, 100% 100%, 0 100%, 0 6px)' }}
          >
            {deckCount}/{copyLimit}
          </span>
        )}
      </div>
    </button>
  )
}
