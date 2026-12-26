// カードを買い物メモに追加する欄（カード詳細と、メモ画面の検索から使う）
import { ShoppingCart } from 'lucide-react'
import { useState } from 'react'
import { printingDisplayLabel } from '../lib/cardLabels'
import { addCardToShopping } from '../lib/shoppingList'
import type { Card } from '../types/card'
import { Stepper } from './Stepper'

interface ShoppingAddFormProps {
  card: Card
  /** 最初に選んでおくイラスト。省略時は「どれでもよい」 */
  initialPrintingId?: string
}

export function ShoppingAddForm({ card, initialPrintingId }: ShoppingAddFormProps) {
  const [printingId, setPrintingId] = useState(initialPrintingId ?? '')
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
              <option value="">どれでもよい</option>
              {card.printings.map((printing) => (
                <option key={printing.printingId} value={printing.printingId}>{printingDisplayLabel(printing)}</option>
              ))}
            </select>
          </label>
        )}
        <Stepper value={quantity} min={1} max={99} onChange={setQuantity} label="買う枚数" />
        <button
          type="button"
          onClick={() => {
            const chosen = card.printings.length > 1 && printingId ? printingId : null
            void addCardToShopping(card.id, chosen, quantity).then(() => setMessage(`${quantity}枚を買い物メモに追加しました`))
          }}
          className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:brightness-110"
        >
          <ShoppingCart className="size-4" />
          メモに追加
        </button>
      </div>
      <p aria-live="polite" className="text-xs font-bold text-success">{message}</p>
    </div>
  )
}
