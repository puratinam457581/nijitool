// 部品06 色の丸。カードの色（7色）を丸で表す
import type { Color } from '../types/card'

const COLOR_CLASS: Record<Color, string> = {
  R: 'bg-nj-r',
  O: 'bg-nj-o',
  Y: 'bg-nj-y',
  G: 'bg-nj-g',
  B: 'bg-nj-b',
  I: 'bg-nj-i',
  V: 'bg-nj-v',
}

const COLOR_NAME: Record<Color, string> = {
  R: '赤',
  O: '橙',
  Y: '黄',
  G: '緑',
  B: '青',
  I: '藍',
  V: '紫',
}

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
          title={COLOR_NAME[color]}
          className={`inline-block rounded-full ${dimension} ${COLOR_CLASS[color]} ${
            color === 'Y' ? 'border border-nj-y-border' : ''
          }`}
        />
      ))}
    </span>
  )
}
