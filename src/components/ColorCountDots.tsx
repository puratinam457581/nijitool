// 部品: 色ごとの枚数を、色の丸＋枚数で表す（デッキ一覧5-06）。グラフを置くスペースが無い場所で使う
import type { Color } from '../types/card'
import type { ColorCount } from '../lib/deckAnalysis'

const COLOR_CLASS: Record<Color, string> = {
  R: 'bg-nj-r',
  O: 'bg-nj-o',
  Y: 'bg-nj-y',
  G: 'bg-nj-g',
  B: 'bg-nj-b',
  I: 'bg-nj-i',
  V: 'bg-nj-v',
}

interface ColorCountDotsProps {
  counts: ColorCount[]
}

export function ColorCountDots({ counts }: ColorCountDotsProps) {
  return (
    <div className="flex items-center gap-1.5">
      {counts.map(({ color, count }) => (
        <div key={color} className="flex flex-col items-center gap-0.5">
          <span
            className={`flex size-5 items-center justify-center rounded-full text-[10px] font-bold text-white ${COLOR_CLASS[color]} ${
              color === 'Y' ? 'border border-nj-y-border' : ''
            }`}
          >
            {color}
          </span>
          <span className="font-display text-[10px] font-bold tabular-nums text-text-main">{count}</span>
        </div>
      ))}
    </div>
  )
}
