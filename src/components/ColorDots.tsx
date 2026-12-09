// 部品06 色の丸。カードの色（7色）を丸で表す
import type { Color } from '../types/card'
import { COLOR_BG, COLOR_LABEL } from '../lib/cardLabels'

interface ColorDotsProps {
  colors: Color[]
  size?: 'sm' | 'lg'
}

export function ColorDots({ colors, size = 'sm' }: ColorDotsProps) {
  const dimension = size === 'lg' ? 'size-4' : 'size-3'

  return (
    <span className="inline-flex items-center gap-1">
      {colors.map((color) => (
        <span
          key={color}
          title={COLOR_LABEL[color]}
          className={`inline-block rounded-full ${dimension} ${COLOR_BG[color]} ${
            color === 'Y' ? 'border border-nj-y-border' : ''
          }`}
        />
      ))}
    </span>
  )
}
