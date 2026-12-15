import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getImageUrl } from '../lib/images'
import type { Piece } from '../lib/battle/state'
import type { Card } from '../types/card'

export type BattleImageSource = (card: Card, printingId: string, size: 'small' | 'large') => Promise<string | null>

export const indexedBattleImage: BattleImageSource = async (card, printingId, size) => {
  const image = card.printings.find((printing) => printing.printingId === printingId)?.image ?? printingId
  return await getImageUrl(image, size) ?? (size === 'large' ? getImageUrl(image, 'small') : null)
}

export function BattleCardImage({ card, piece, source, preview = false, large = false }: {
  card: Card
  piece: Pick<Piece, 'printingId' | 'rested'>
  source: BattleImageSource
  preview?: boolean
  large?: boolean
}) {
  const [loaded, setLoaded] = useState<{ key: string; url: string | null }>()
  const printingId = card.printings.find((printing) => printing.printingId === piece.printingId)?.printingId ?? card.printings[0]?.printingId
  const size = preview ? 'large' : 'small'
  const key = printingId + '/' + size
  useEffect(() => {
    if (!printingId) return
    let current = true
    source(card, printingId, size).then((url) => { if (current) setLoaded({ key, url }) }).catch(() => {})
    return () => { current = false }
  }, [card, key, printingId, size, source])
  const url = loaded?.key === key ? loaded.url : undefined
  const handleError = () => setLoaded({ key, url: null })
  if (preview || large) {
    return <div className={'grid w-full place-items-center overflow-hidden rounded-lg bg-background ' + (large ? 'h-[min(10rem,24dvh)]' : 'h-full')}>
      {url ? <img alt={preview ? card.name : ''} src={url} onError={handleError}
        className="size-full min-h-0 object-contain" />
        : (!printingId || loaded?.key === key) && <span className="px-2 text-center text-xs font-semibold text-text-muted">{card.name}</span>}
    </div>
  }
  return (
    <span className="absolute inset-0 grid place-items-center overflow-hidden rounded-[inherit]">
      {url ? <img alt="" src={url} onError={handleError} draggable={false}
        className={piece.rested ? 'absolute left-1/2 top-1/2 h-[139.68%] w-[71.59%] max-w-none -translate-x-1/2 -translate-y-1/2 object-contain' : 'size-full object-contain'}
        style={piece.rested ? { transform: 'rotate(90deg)' } : undefined} />
        : (!printingId || loaded?.key === key) && <span className="px-1 text-center text-[10px] font-bold text-text-muted">{card.name}</span>}
    </span>
  )
}

export function BattleCardPreview({ card, piece, source, anchor, portalTarget }: {
  card: Card; piece: Piece; source: BattleImageSource; anchor: HTMLElement; portalTarget?: HTMLElement
}) {
  const box = anchor.getBoundingClientRect()
  const ratio = card.type === 'channel' ? 88 / 63 : 63 / 88
  const width = Math.min(window.innerWidth * 0.43, window.innerHeight * 0.78 * ratio, card.type === 'channel' ? 540 : 420)
  const height = width / ratio
  const left = box.right + width + 18 < window.innerWidth ? box.right + 10 : Math.max(8, box.left - width - 10)
  const top = Math.max(8, Math.min(box.top, window.innerHeight - height - 8))
  return createPortal(
    <aside className="pointer-events-none fixed z-[70] overflow-hidden rounded-lg bg-surface shadow-xl"
      aria-label="カードの拡大表示" style={{ left, top, width, height }} role="tooltip">
      <BattleCardImage card={card} piece={piece} source={source} preview />
    </aside>,
    portalTarget ?? document.fullscreenElement ?? document.body,
  )
}

