// CONTENTS.md 5-08 ダイアログ：チャンネル選択（既存デッキの「チャンネルカードを変更」用の軽量モーダル。
// 新規デッキ作成時の全面ページはChannelSelectScreen。どちらもChannelGridの見た目を使い回す）
import type { Card } from '../types/card'
import { ChannelGrid } from './ChannelGrid'
import { Dialog } from './Dialog'

interface ChannelSelectDialogProps {
  channels: Card[]
  onSelect: (channelId: string | null) => void
  onViewDetail: (cardId: string) => void
  onClose: () => void
}

export function ChannelSelectDialog({ channels, onSelect, onViewDetail, onClose }: ChannelSelectDialogProps) {
  return (
    <Dialog ariaLabel="チャンネル選択" onClose={onClose} maxWidthPx={640}>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-main">チャンネル選択</h2>
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="text-sm font-bold text-secondary hover:underline"
          >
            指定なし
          </button>
        </div>

        <ChannelGrid channels={channels} onSelect={onSelect} onViewDetail={onViewDetail} />
      </div>
    </Dialog>
  )
}
