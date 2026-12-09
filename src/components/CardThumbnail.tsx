// 部品01 カードの小さい表示（グリッド用）＋ 部品03 画像なしカードの代替表示
import { useEffect, useState } from 'react'
import { COLOR_BG, cardAspectRatio } from '../lib/cardLabels'
import { getImageUrl } from '../lib/images'
import { useSettings } from '../lib/settingsContext'
import type { Card, CardClass, Printing } from '../types/card'
import { ColorDots } from './ColorDots'

const CLASS_BG: Record<CardClass, string> = {
  sol: 'bg-class-sol',
  luna: 'bg-class-luna',
  comet: 'bg-class-comet',
  stella: 'bg-class-stella',
}

interface CardThumbnailProps {
  card: Card
  printing: Printing
  ownedCount: number
  onClick?: () => void
}

export function CardThumbnail({ card, printing, ownedCount, onClick }: CardThumbnailProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const { settings } = useSettings()

  useEffect(() => {
    let cancelled = false
    setImageUrl(null)
    // チャンネルはグリッドの2マス分の幅で表示する（下のstyle）ため、「小」のままだと引き伸ばされてぼやける。「大」を使う
    getImageUrl(printing.image, card.type === 'channel' ? 'large' : 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [printing.image, card.type])

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative block w-full text-left"
      style={card.type === 'channel' ? { gridColumn: 'span 2' } : undefined}
      aria-label={`${card.name}のカード詳細を開く`}
    >
      <div
        className="relative overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)] transition-transform group-hover:scale-[1.04]"
        style={{ aspectRatio: cardAspectRatio(card.type) }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
        ) : (
          <CardFallback card={card} />
        )}

        {settings.showOwnedCount && (
          <span
            className={`absolute bottom-0 right-0 px-1.5 py-0.5 font-display text-xs font-bold text-white ${
              ownedCount > 0 ? 'bg-primary/90' : 'bg-text-muted/90'
            }`}
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)' }}
          >
            ×{ownedCount}
          </span>
        )}
      </div>
    </button>
  )
}

function CardFallback({ card }: { card: Card }) {
  // クラスが無いカード（カラーカードなど）は、自分の色（colors[0]）で帯の色を決める
  const stripeClass = card.classes[0] ? CLASS_BG[card.classes[0]] : card.colors[0] ? COLOR_BG[card.colors[0]] : 'bg-border'
  return (
    <div className="flex h-full w-full flex-col bg-surface">
      <div className={`h-1/3 w-full ${stripeClass}`} />
      <div className="flex flex-1 flex-col justify-between p-1.5">
        {card.level !== undefined && (
          <span className="font-display text-xs font-bold text-primary">Lv{card.level}</span>
        )}
        <p className="line-clamp-2 text-center text-xs font-bold text-text-main">{card.name}</p>
        <ColorDots colors={card.colors} />
      </div>
    </div>
  )
}
