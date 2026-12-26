// 部品09 確認ダイアログ（CONTENTS.md 5-1）
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  message: string
  confirmLabel?: string
  tone?: 'normal' | 'danger'
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ message, confirmLabel = '実行', tone = 'normal', onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog ariaLabel="確認" onClose={onCancel} maxWidthPx={400}>
      <div className="flex flex-col gap-6 p-6">
        <p className="whitespace-pre-line pr-6 text-sm text-text-main">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-full px-4 py-2 text-sm font-bold text-white hover:brightness-110 ${
              tone === 'danger' ? 'bg-error' : 'bg-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
