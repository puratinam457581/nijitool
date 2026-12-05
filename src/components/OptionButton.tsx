// 選べる項目（絞り込みの選択肢）。DESIGN.md 5-1「選べる項目」
import { Check } from 'lucide-react'

interface OptionButtonProps {
  label: string
  selected: boolean
  onClick: () => void
}

export function OptionButton({ label, selected, onClick }: OptionButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md border px-3 py-2 text-left text-sm font-bold transition-colors ${
        selected ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-text-main'
      }`}
    >
      {selected && <Check className="size-4 shrink-0" />}
      {label}
    </button>
  )
}
