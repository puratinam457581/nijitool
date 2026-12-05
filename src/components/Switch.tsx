// 部品：スイッチ（DESIGN.md 5-1）。幅44px・高さ24px、オンは空色、オフは枠色。横に「オン／オフ」の文字
interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <label className="flex shrink-0 items-center gap-2 text-xs font-bold text-text-main">
      {label && <span>{label}</span>}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-secondary' : 'bg-empty-slot-border'}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
      <span className="shrink-0 whitespace-nowrap text-text-muted">{checked ? 'オン' : 'オフ'}</span>
    </label>
  )
}
