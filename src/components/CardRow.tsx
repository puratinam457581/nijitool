// 部品02 カードの行表示。カード一覧のテキスト・表表示で使う
import { TYPE_LABEL } from '../lib/cardLabels'
import type { Card } from '../types/card'
import { ClassBadge } from './ClassBadge'
import { ColorDots } from './ColorDots'

interface CardRowProps {
  card: Card
  ownedCount: number
  onClick?: () => void
}

export function CardRow({ card, ownedCount, onClick }: CardRowProps) {
  const owned = ownedCount > 0

  return (
    <button
      type="button"
      onClick={onClick}
      className="grid w-full grid-cols-[1fr_5rem_5rem_3rem_4.5rem_4.5rem_7rem_3.5rem] items-center gap-2 border-b border-border px-3 py-2 text-left text-sm hover:bg-sky-light"
    >
      <span className="truncate font-bold text-text-main">{card.name}</span>
      <span className="text-text-muted">{TYPE_LABEL[card.type]}</span>
      <ClassBadge cardClass={card.class} />
      <span className="font-display font-bold tabular-nums text-primary">
        {card.level !== undefined ? `Lv${card.level}` : ''}
      </span>
      <span className="font-display font-bold tabular-nums text-text-main">
        {card.power !== undefined ? card.power.toLocaleString() : ''}
      </span>
      <ColorDots colors={card.colors} />
      <span className="truncate text-xs text-text-muted">{card.id}</span>
      <span className={`font-display font-bold tabular-nums ${owned ? 'text-primary' : 'text-text-muted'}`}>
        ×{ownedCount}
      </span>
    </button>
  )
}

export function CardRowHeader() {
  return (
    <div className="grid w-full grid-cols-[1fr_5rem_5rem_3rem_4.5rem_4.5rem_7rem_3.5rem] items-center gap-2 border-b border-border bg-sky-light px-3 py-2 text-xs font-bold text-text-muted">
      <span>名前</span>
      <span>種類</span>
      <span>クラス</span>
      <span>Lv</span>
      <span>パワー</span>
      <span>色</span>
      <span>カード番号</span>
      <span>所持</span>
    </div>
  )
}
