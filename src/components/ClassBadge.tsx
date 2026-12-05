// 部品07 クラスの印。クラス色の小さな平行四辺形＋日本語名
import type { CardClass } from '../types/card'
import { CLASS_LABEL } from '../lib/cardLabels'

const CLASS_BG: Record<CardClass, string> = {
  sol: 'bg-class-sol',
  luna: 'bg-class-luna',
  comet: 'bg-class-comet',
  stella: 'bg-class-stella',
}

const CLASS_TEXT: Record<CardClass, string> = {
  sol: 'text-class-sol-text',
  luna: 'text-class-luna-text',
  comet: 'text-class-comet-text',
  stella: 'text-class-stella-text',
}

interface ClassBadgeProps {
  cardClass: CardClass
}

export function ClassBadge({ cardClass }: ClassBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-block h-3 w-2 -skew-x-12 ${CLASS_BG[cardClass]}`} aria-hidden="true" />
      <span className={`text-sm font-bold ${CLASS_TEXT[cardClass]}`}>{CLASS_LABEL[cardClass]}</span>
    </span>
  )
}
