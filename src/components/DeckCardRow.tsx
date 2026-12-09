// デッキ編成の表示切替「テキスト」「まとめ」で使う、デッキ内カード1件分の行表示
import type { Card } from '../types/card'
import { ClassBadge } from './ClassBadge'

interface DeckCardRowProps {
  card: Card
  count: number
  hasViolation?: boolean
  highlighted?: boolean
  onClick?: () => void
}

export function DeckCardRow({ card, count, hasViolation, highlighted, onClick }: DeckCardRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left text-sm hover:bg-sky-light ${
        highlighted ? 'bg-warning/10' : ''
      }`}
    >
      <span className="w-9 shrink-0 font-display font-bold tabular-nums text-primary">×{count}</span>
      <span className="flex-1 truncate font-bold text-text-main">{card.name}</span>
      <ClassBadge classes={card.classes} />
      <span className="w-10 shrink-0 text-right font-display font-bold tabular-nums text-primary">
        {card.level !== undefined ? `Lv${card.level}` : ''}
      </span>
      {hasViolation && (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-warning text-xs font-bold text-white" aria-hidden="true">
          !
        </span>
      )}
    </button>
  )
}
