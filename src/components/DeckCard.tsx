// 部品: デッキのカード（CONTENTS.md 5-06 要素03・04、DESIGN.md「デッキのカード」）
import { Heart, Layers, MoreVertical } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cardAspectRatio } from '../lib/cardLabels'
import { colorDistribution, COMPLETE_DECK_SIZE, ownedDeckCount } from '../lib/deckAnalysis'
import { deckCardCount } from '../lib/decks'
import { getImageUrl } from '../lib/images'
import { useSettings } from '../lib/settingsContext'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { ClassBadge } from './ClassBadge'
import { ColorCountDots } from './ColorCountDots'

interface DeckCardProps {
  deck: Deck
  channel: Card | null
  cardsById: Map<string, Card>
  ownedCountByPrintingId: Map<string, number>
  /** ルール違反の件数。0なら印を出さない */
  violationCount: number
  isRenaming: boolean
  onOpen: () => void
  onStartRename: () => void
  onToggleFavorite: () => void
  onCommitRename: (name: string) => void
  onCancelRename: () => void
  onDuplicate: () => void
  onDelete: () => void
}

export function DeckCard({
  deck,
  channel,
  cardsById,
  ownedCountByPrintingId,
  violationCount,
  isRenaming,
  onOpen,
  onStartRename,
  onToggleFavorite,
  onCommitRename,
  onCancelRename,
  onDuplicate,
  onDelete,
}: DeckCardProps) {
  const { settings } = useSettings()
  const [menuOpen, setMenuOpen] = useState(false)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [menuOpen])

  useEffect(() => {
    if (!channel) {
      setImageUrl(null)
      return
    }
    const printing = channel.printings.find((p) => p.printingId === deck.channelPrintingId) ?? channel.printings[0]
    let cancelled = false
    // 画像を大きく表示するため「大」を使う（小だとぼやける。2026-12-07）
    void getImageUrl(printing.image, 'large').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel, deck.channelPrintingId])

  const count = deckCardCount(deck)
  const countClass = count === 50 ? 'text-success' : count > 50 ? 'text-warning' : 'text-primary'
  const colorCounts = useMemo(() => colorDistribution(deck.cards, cardsById), [deck.cards, cardsById])

  const ownedInDeck = useMemo(
    () => ownedDeckCount(deck.cards, cardsById, ownedCountByPrintingId),
    [deck.cards, cardsById, ownedCountByPrintingId],
  )

  return (
    <div
      className="deck-tile relative flex cursor-pointer flex-col rounded-xl border border-border bg-surface p-4 shadow-[0_2px_8px_rgba(11,43,76,0.08)] hover:border-secondary"
      onClick={() => {
        if (!isRenaming) onOpen()
      }}
    >
      <div className="flex items-start justify-between gap-2">
        {isRenaming ? (
          <input
            autoFocus
            defaultValue={deck.name}
            onClick={(event) => event.stopPropagation()}
            onBlur={(event) => onCommitRename(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onCommitRename((event.target as HTMLInputElement).value)
              if (event.key === 'Escape') onCancelRename()
            }}
            className="w-full rounded border border-secondary px-1 text-base font-bold text-text-main outline-none"
          />
        ) : (
          <h3 className="min-w-0 text-base font-bold text-text-main">
            <button type="button" className="line-clamp-2 text-left wrap-anywhere" onClick={event => {
              event.stopPropagation()
              onOpen()
            }}>{deck.favorite && <Heart role="img" aria-label="お気に入り" className="mr-1 inline size-4 align-[-2px] text-error" fill="currentColor" />}{deck.name}</button>
          </h3>
        )}

        <div ref={menuRef} className="relative shrink-0" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="デッキのメニュー"
            className="flex size-8 items-center justify-center rounded-full text-text-muted hover:bg-sky-light hover:text-text-main"
          >
            <MoreVertical className="size-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-9 z-10 w-36 rounded-md border border-border bg-surface py-1 text-sm shadow-[0_4px_10px_rgba(11,43,76,0.18)]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onToggleFavorite()
                }}
                className="block w-full px-3 py-2 text-left hover:bg-sky-light"
              >
                {deck.favorite ? 'お気に入り解除' : 'お気に入り'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onDuplicate()
                }}
                className="block w-full px-3 py-2 text-left hover:bg-sky-light"
              >
                複製
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onStartRename()
                }}
                className="block w-full px-3 py-2 text-left hover:bg-sky-light"
              >
                名前の変更
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onDelete()
                }}
                className="block w-full px-3 py-2 text-left text-error hover:bg-sky-light"
              >
                削除
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <div
          className="w-32 shrink-0 overflow-hidden rounded-md bg-sky-light"
          style={{ aspectRatio: cardAspectRatio('channel') }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt={channel?.name ?? ''} className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-text-muted"><Layers size={24} /></div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          {channel ? <ClassBadge classes={channel.classes} /> : <span className="text-xs text-text-muted">チャンネル未選択</span>}
          <div className="mt-2.5 flex flex-col gap-2.5">
            {channel && <p className="truncate text-sm font-bold text-text-main">{channel.name}</p>}
            <ColorCountDots counts={colorCounts} />
          </div>
        </div>

        <p className={`font-display text-xl font-bold ${countClass}`}>
          {count}
          <span className="text-sm text-text-muted">/50</span>
        </p>
      </div>

      {/* 完成度：デッキ50枚のうち、手元にある枚数（「所持枚数の表示」がオフなら出さない） */}
      {settings.showOwnedCount && (
        <div className="mt-3 flex items-center gap-2">
          <div className="deck-meter flex-1" aria-hidden="true">
            <i
              style={{ width: (ownedInDeck / COMPLETE_DECK_SIZE) * 100 + '%' }}
              className={ownedInDeck >= COMPLETE_DECK_SIZE ? 'bg-success' : 'bg-secondary'}
            />
          </div>
          <p className="shrink-0 text-xs text-text-muted tabular-nums">
            所持 {ownedInDeck}/{COMPLETE_DECK_SIZE}
          </p>
        </div>
      )}
      {deck.memo && <p className="mt-2 line-clamp-2 text-xs text-text-muted">{deck.memo}</p>}

      <div className="mt-3 flex items-center justify-between gap-2">
        {violationCount > 0 ? (
          <span className="inline-flex w-fit items-center gap-1 rounded-full bg-warning px-2 py-0.5 text-xs font-bold text-white">
            ! 違反 {violationCount}件
          </span>
        ) : (
          <span />
        )}
        <p className="text-xs text-text-muted">更新: {new Date(deck.updatedAt).toLocaleDateString('ja-JP')}</p>
      </div>
    </div>
  )
}
