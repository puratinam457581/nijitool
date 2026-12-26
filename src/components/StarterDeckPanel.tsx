// カード一覧でスターターデッキを開いたときの「購入数」欄。＋／−で1箱分の所持枚数をまとめて増減する
import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { changeStarterBoxes, MAX_STARTER_BOXES, type StarterContents } from '../lib/starterDeck'
import { ConfirmDialog } from './ConfirmDialog'

interface StarterDeckPanelProps {
  productId: string
  productName: string
  contents: StarterContents
  boxes: number
}

export function StarterDeckPanel({ productId, productName, contents, boxes }: StarterDeckPanelProps) {
  const [pending, setPending] = useState<1 | -1 | null>(null)
  const buttonClass = 'flex size-9 items-center justify-center rounded-full border border-border bg-surface text-primary hover:border-secondary disabled:opacity-40'
  const detail = `チャンネル1枚と、デッキ50枚（SDRは通常版と★版を1枚ずつ、ほかは通常版4枚）`

  return (
    <section aria-label="購入数" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-sky-light px-3 py-2 sm:px-4">
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-text-main">購入数</span>
        <button type="button" className={buttonClass} aria-label="購入数を1箱減らす" disabled={!contents.complete || boxes <= 0} onClick={() => setPending(-1)}>
          <Minus className="size-4" />
        </button>
        <output className="min-w-8 text-center font-display text-lg font-bold text-primary">{boxes}</output>
        <button type="button" className={buttonClass} aria-label="購入数を1箱増やす" disabled={!contents.complete || boxes >= MAX_STARTER_BOXES} onClick={() => setPending(1)}>
          <Plus className="size-4" />
        </button>
      </div>
      <p className="min-w-0 flex-1 basis-60 text-xs text-text-muted">
        {contents.complete
          ? `1箱分（${detail}）を、所持枚数にまとめて足し引きします。ほかの★付きのイラストは、カードの詳細で入力してください。`
          : contents.missingKira > 0
            ? `SDRの★版がまだ登録されていないため（${contents.missingKira}種類）、まとめて登録できません。`
            : `カードデータがそろっていないため、まとめて登録できません（チャンネル${contents.channel}枚、デッキ${contents.main}枚）。`}
      </p>
      {pending !== null && (
        <ConfirmDialog
          message={
            pending === 1
              ? `今の所持枚数に、「${productName}」1箱分を足します。\n（${detail}）\n\nこの箱の分を手で入力済みの場合は、二重になります。`
              : `今の所持枚数から、「${productName}」1箱分を引きます。\n（${detail}）`
          }
          confirmLabel={pending === 1 ? '1箱分を足す' : '1箱分を引く'}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const delta = pending
            setPending(null)
            void changeStarterBoxes(productId, contents, delta)
          }}
        />
      )}
    </section>
  )
}
