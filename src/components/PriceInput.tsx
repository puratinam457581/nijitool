// 目安の単価（円）の入力欄。数字以外は捨て、空にすると未入力に戻す
import { useState } from 'react'
import { MAX_PRICE } from '../lib/shoppingList'

interface PriceInputProps {
  price: number | null
  /** 書き換え先（どれでもよい行はイラストの番号） */
  target: string | null
  onChange: (target: string | null, price: number | null) => void
  label: string
}

export function PriceInput({ price, target, onChange, label }: PriceInputProps) {
  // 入力中は打った文字をそのまま出し、書き換え先も変えない（どれでもよい行の一番安いイラストが途中で入れ替わらないように）
  const [draft, setDraft] = useState<{ text: string; target: string | null } | null>(null)
  return (
    <input
      type="text"
      inputMode="numeric"
      value={draft?.text ?? price ?? ''}
      placeholder="未入力"
      aria-label={label}
      onFocus={(event) => {
        setDraft({ text: price === null ? '' : String(price), target })
        const input = event.currentTarget
        requestAnimationFrame(() => input.select())
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      onChange={(event) => {
        const locked = draft?.target ?? target
        setDraft({ text: event.target.value, target: locked })
        const digits = event.target.value.normalize('NFKC').replace(/\D/g, '')
        onChange(locked, digits ? Math.min(MAX_PRICE, Number(digits)) : null)
      }}
      className="h-8 w-20 rounded-md border border-border bg-surface px-2 text-right text-sm text-text-main outline-none focus:border-secondary"
    />
  )
}
