// 部品07 クラスの印。クラスのアイコン画像＋日本語名（public/class-icons/、公式画像ではなく自作のため暗号化不要）
// 2026-12-09変更: 2クラス以上を持つチャンネルカード（例: ルナ＋コメット）に対応するため、配列で受け取り並べて表示する
import type { CardClass } from '../types/card'
import { CLASS_LABEL, classIconUrl } from '../lib/cardLabels'

const CLASS_TEXT: Record<CardClass, string> = {
  sol: 'text-class-sol-text',
  luna: 'text-class-luna-text',
  comet: 'text-class-comet-text',
  stella: 'text-class-stella-text',
}

interface ClassBadgeProps {
  classes: CardClass[]
}

/** classesが空（カラーカードなど）のときは何も表示しない */
export function ClassBadge({ classes }: ClassBadgeProps) {
  if (classes.length === 0) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {classes.map((cardClass) => (
        <span key={cardClass} className="inline-flex items-center gap-1">
          <img src={classIconUrl(cardClass)} alt="" aria-hidden="true" className="h-4 w-4" />
          <span className={`text-sm font-bold ${CLASS_TEXT[cardClass]}`}>{CLASS_LABEL[cardClass]}</span>
        </span>
      ))}
    </span>
  )
}
