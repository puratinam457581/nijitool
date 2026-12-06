// CONTENTS.md 5-08 ダイアログ：チャンネル選択
import { useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import { CLASS_LABEL, cardAspectRatio } from '../lib/cardLabels'
import { getImageUrl } from '../lib/images'
import type { Card, CardClass } from '../types/card'
import { Dialog } from './Dialog'

const CLASS_ORDER: CardClass[] = ['sol', 'luna', 'comet', 'stella']

interface ChannelSelectDialogProps {
  channels: Card[]
  onSelect: (channelId: string | null) => void
  onViewDetail: (cardId: string) => void
  onClose: () => void
}

export function ChannelSelectDialog({ channels, onSelect, onViewDetail, onClose }: ChannelSelectDialogProps) {
  const groups = CLASS_ORDER.map((cardClass) => ({
    cardClass,
    channels: channels.filter((channel) => channel.class === cardClass),
  })).filter((group) => group.channels.length > 0)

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

        {groups.map((group) => (
          <section key={group.cardClass}>
            <h3 className="mb-2 text-sm font-bold text-text-muted">{CLASS_LABEL[group.cardClass]}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {group.channels.map((channel) => (
                <ChannelCard
                  key={channel.id}
                  channel={channel}
                  onSelect={() => onSelect(channel.id)}
                  onViewDetail={() => onViewDetail(channel.id)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Dialog>
  )
}

function ChannelCard({
  channel,
  onSelect,
  onViewDetail,
}: {
  channel: Card
  onSelect: () => void
  onViewDetail: () => void
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getImageUrl(channel.printings[0].image, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel.printings])

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onSelect}
        className="group block w-full text-left"
        aria-label={`${channel.name}を選ぶ`}
      >
        <div
          className="overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)] transition-transform group-hover:scale-[1.04]"
          style={{ aspectRatio: cardAspectRatio(channel.type) }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt={channel.name} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-surface" />
          )}
        </div>
        <p className="mt-1 line-clamp-2 text-center text-xs font-bold text-text-main">{channel.name}</p>
      </button>
      <button
        type="button"
        onClick={onViewDetail}
        aria-label={`${channel.name}を詳しく見る`}
        className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-primary/80 text-white hover:bg-primary"
      >
        <Info className="size-4" />
      </button>
    </div>
  )
}
