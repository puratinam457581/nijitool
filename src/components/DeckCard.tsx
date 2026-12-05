// 部品: デッキのカード（CONTENTS.md 5-06 要素03・04、DESIGN.md「デッキのカード」）
import { MoreVertical } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { deckCardCount } from '../lib/decks'
import { getImageUrl } from '../lib/images'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { ClassBadge } from './ClassBadge'
import { ColorDots } from './ColorDots'

interface DeckCardProps {
  deck: Deck
  channel: Card | null
  /** ルール違反の件数。0なら印を出さない */
  violationCount: number
  isRenaming: boolean
  onOpen: () => void
  onStartRename: () => void
  onCommitRename: (name: string) => void
  onCancelRename: () => void
  onDuplicate: () => void
  onDelete: () => void
}

export function DeckCard({
  deck,
  channel,
  violationCount,
  isRenaming,
  onOpen,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onDuplicate,
  onDelete,
}: DeckCardProps) {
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
    let cancelled = false
    void getImageUrl(channel.printings[0].image, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel])

  const count = deckCardCount(deck)
  const countClass = count === 50 ? 'text-success' : count > 50 ? 'text-warning' : 'text-primary'

  return (
    <div
      className="relative flex cursor-pointer flex-col rounded-xl border border-border bg-surface p-4 shadow-[0_2px_8px_rgba(11,43,76,0.08)] hover:border-secondary"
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
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="line-clamp-2 text-base font-bold text-text-main">{deck.name}</h3>
            {violationCount > 0 && (
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-warning px-2 py-0.5 text-xs font-bold text-white">
                ! 違反 {violationCount}件
              </span>
            )}
          </div>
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

      <div className="mt-3 flex items-center gap-3">
        <div className="size-16 shrink-0 overflow-hidden rounded-md bg-sky-light">
          {imageUrl ? (
            <img src={imageUrl} alt={channel?.name ?? ''} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-text-muted">無</div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {channel ? <ClassBadge cardClass={channel.class} /> : <span className="text-xs text-text-muted">チャンネル未選択</span>}
          {channel && <ColorDots colors={channel.colors} />}
        </div>

        <p className={`font-display text-xl font-bold ${countClass}`}>
          {count}
          <span className="text-sm text-text-muted">/50</span>
        </p>
      </div>

      <p className="mt-3 text-right text-xs text-text-muted">
        更新: {new Date(deck.updatedAt).toLocaleDateString('ja-JP')}
      </p>
    </div>
  )
}
