// 部品。範囲の絞り込み（Lv・パワー）用の、ひし形の取っ手が2つあるスライダー（公式サイトの絞り込み表示を参考）
// 値が全体(min〜max)のままなら「絞り込みなし」としてnull/nullを返す

interface DualRangeSliderProps {
  min: number
  max: number
  step: number
  valueMin: number | null
  valueMax: number | null
  onChange: (min: number | null, max: number | null) => void
  formatValue?: (value: number) => string
}

export function DualRangeSlider({ min, max, step, valueMin, valueMax, onChange, formatValue }: DualRangeSliderProps) {
  const currentMin = valueMin ?? min
  const currentMax = valueMax ?? max
  const active = valueMin !== null || valueMax !== null
  const format = formatValue ?? ((value: number) => String(value))

  function emit(nextMin: number, nextMax: number) {
    onChange(nextMin <= min && nextMax >= max ? null : nextMin, nextMin <= min && nextMax >= max ? null : nextMax)
  }

  const percentMin = ((currentMin - min) / (max - min)) * 100
  const percentMax = ((currentMax - min) / (max - min)) * 100

  return (
    <div className="px-2 pt-1 pb-2">
      <div className="relative h-5">
        <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-border" />
        <div
          className={`absolute top-1/2 h-1 -translate-y-1/2 rounded-full ${active ? 'bg-primary' : 'bg-border'}`}
          style={{ left: `${percentMin}%`, right: `${100 - percentMax}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={currentMin}
          onChange={(event) => emit(Math.min(Number(event.target.value), currentMax), currentMax)}
          className={`dual-range-input ${active ? 'dual-range-input--active' : ''}`}
          aria-label="最小"
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={currentMax}
          onChange={(event) => emit(currentMin, Math.max(Number(event.target.value), currentMin))}
          className={`dual-range-input ${active ? 'dual-range-input--active' : ''}`}
          aria-label="最大"
        />
      </div>
      <div className="relative mt-1 h-5 text-sm font-bold text-text-main" style={{ fontFamily: 'var(--font-display)' }}>
        <span className="absolute -translate-x-1/2" style={{ left: `${percentMin}%` }}>
          {format(currentMin)}
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: `${percentMax}%` }}>
          {format(currentMax)}
        </span>
      </div>
    </div>
  )
}
