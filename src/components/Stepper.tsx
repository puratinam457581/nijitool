// 部品08 増減ボタン（−／枚数／＋）。上限・下限では押せない
interface StepperProps {
  value: number
  min?: number
  max?: number
  onChange: (value: number) => void
  label?: string
}

export function Stepper({ value, min = 0, max = 99, onChange, label }: StepperProps) {
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        aria-label={label ? `${label}を1枚減らす` : '1枚減らす'}
        className="flex size-8 items-center justify-center rounded-full border border-primary text-lg font-bold text-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        −
      </button>
      <span className="w-8 text-center font-display text-base font-bold tabular-nums text-text-main">{value}</span>
      <button
        type="button"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={label ? `${label}を1枚増やす` : '1枚増やす'}
        className="flex size-8 items-center justify-center rounded-full bg-primary text-lg font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        ＋
      </button>
    </div>
  )
}
