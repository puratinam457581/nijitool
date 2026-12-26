// カードを買取メモに追加する欄（イラスト・枚数）。カード詳細と、買取メモの検索から使う
import { Banknote } from 'lucide-react'
import { useState } from 'react'
import { printingDisplayLabel } from '../lib/cardLabels'
import { addSellCard } from '../lib/sellMemo'
import type { Card } from '../types/card'
import { Stepper } from './Stepper'

export function SellAddForm({ card, initialPrintingId }: { card: Card; initialPrintingId?: string }) {
  const [printingId, setPrintingId] = useState(initialPrintingId ?? card.printings[0]?.printingId ?? '')
  const [quantity, setQuantity] = useState(1)
  const [message, setMessage] = useState('')

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {card.printings.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-text-muted">
            イラスト
            <select
              value={printingId}
              onChange={(event) => setPrintingId(event.target.value)}
              className="h-9 rounded-md border border-border bg-surface px-2 text-sm text-text-main"
            >
              {card.printings.map((printing) => (
                <option key={printing.printingId} value={printing.printingId}>{printingDisplayLabel(printing)}</option>
              ))}
            </select>
          </label>
        )}
        <Stepper value={quantity} min={1} max={99} onChange={setQuantity} label="売る枚数" />
        <button
          type="button"
          onClick={() => void addSellCard(card.id, printingId, quantity).then(() => setMessage(`${quantity}枚を買取メモに追加しました`))}
          className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:brightness-110"
        >
          <Banknote className="size-4" />
          買取メモに追加
        </button>
      </div>
      <p aria-live="polite" className="text-xs font-bold text-success">{message}</p>
    </div>
  )
}
