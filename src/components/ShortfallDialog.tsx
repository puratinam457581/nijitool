// デッキの足りない分を、どのメモに入れるかを選ぶ
import { useState } from 'react'
import { lastMemoId, MAX_MEMO_NAME_LENGTH } from '../lib/shoppingList'
import { useMemos } from '../lib/useMemos'
import { Dialog } from './Dialog'

interface ShortfallDialogProps {
  deckName: string
  onPick: (target: { memoId: string } | { newName: string }) => void
  onCancel: () => void
}

export function ShortfallDialog({ deckName, onPick, onCancel }: ShortfallDialogProps) {
  const memos = useMemos()
  const name = deckName.trim().slice(0, MAX_MEMO_NAME_LENGTH) || '新しいメモ'
  const sameName = memos.find((memo) => memo.name === name)
  // 選ぶまでは、同じ名前のメモがあればそこへ、無ければ新しく作る
  const [mode, setMode] = useState<'existing' | 'new'>()
  const [memoId, setMemoId] = useState<string>()
  const current = mode ?? (sameName ? 'existing' : 'new')
  const target = memoId ?? sameName?.id ?? (memos.find((memo) => memo.id === lastMemoId()) ?? memos[0])?.id

  return (
    <Dialog ariaLabel="追加先のメモ" onClose={onCancel} maxWidthPx={420}>
      <div className="flex flex-col gap-4 p-6">
        <p className="pr-6 text-sm font-bold text-text-main">足りないカードをどこに追加しますか？</p>
        <label className="flex items-start gap-2 text-sm text-text-main">
          <input type="radio" name="shortfall-target" checked={current === 'new'} onChange={() => setMode('new')} className="mt-0.5" />
          <span className="min-w-0 break-words">「{name}」という名前で新しく作る</span>
        </label>
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm text-text-main">
            <input type="radio" name="shortfall-target" checked={current === 'existing'} onChange={() => setMode('existing')} />
            今あるメモに追加する
          </label>
          <select
            value={target ?? ''}
            onChange={(event) => {
              setMemoId(event.target.value)
              setMode('existing')
            }}
            aria-label="追加するメモ"
            className="ml-6 h-9 rounded-md border border-border bg-surface px-2 text-sm text-text-main"
          >
            {memos.map((memo) => <option key={memo.id} value={memo.id}>{memo.name}</option>)}
          </select>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main">キャンセル</button>
          <button
            type="button"
            onClick={() => onPick(current === 'existing' && target ? { memoId: target } : { newName: name })}
            className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white"
          >
            追加
          </button>
        </div>
      </div>
    </Dialog>
  )
}
