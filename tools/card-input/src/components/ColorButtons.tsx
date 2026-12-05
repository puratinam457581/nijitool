import { COLOR_LABEL } from '../../../../src/lib/cardLabels.ts'
import type { Color } from '../types'

const ALL_COLORS: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']

const COLOR_BG: Record<Color, string> = {
  R: '#e4423f',
  O: '#e38425',
  Y: '#e0c021',
  G: '#4caf50',
  B: '#3d7fd6',
  I: '#4b4fb0',
  V: '#8e4fb0',
}

export function ColorButtons({ value, onChange }: { value: Color[]; onChange: (next: Color[]) => void }) {
  function toggle(color: Color) {
    onChange(value.includes(color) ? value.filter((c) => c !== color) : [...value, color])
  }

  return (
    <div className="flex flex-wrap gap-2">
      {ALL_COLORS.map((color) => {
        const active = value.includes(color)
        return (
          <button
            key={color}
            type="button"
            onClick={() => toggle(color)}
            className="flex h-9 w-16 items-center justify-center rounded border text-sm font-bold text-white"
            style={{
              backgroundColor: active ? COLOR_BG[color] : '#d1d5db',
              borderColor: active ? COLOR_BG[color] : '#9ca3af',
              opacity: active ? 1 : 0.6,
            }}
          >
            {COLOR_LABEL[color]}
          </button>
        )
      })}
    </div>
  )
}
