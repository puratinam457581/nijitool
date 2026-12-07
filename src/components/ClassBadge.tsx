// 部品07 クラスの印。クラスのアイコン画像＋日本語名（public/class-icons/、公式画像ではなく自作のため暗号化不要）
import type { CardClass } from '../types/card'
import { CLASS_LABEL, classIconUrl } from '../lib/cardLabels'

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
      <img src={classIconUrl(cardClass)} alt="" aria-hidden="true" className="h-4 w-4" />
      <span className={`text-sm font-bold ${CLASS_TEXT[cardClass]}`}>{CLASS_LABEL[cardClass]}</span>
    </span>
  )
}
