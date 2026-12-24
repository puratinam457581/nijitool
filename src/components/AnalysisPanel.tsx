// CONTENTS.md 5-07 要素10 分析。デッキ編成画面の「分析」側（PCでは右カラム、スマホでは分析タブ）に
// 常時表示するパネル（2026-12-07: デッキコードは廃止。チャンネルカードを変更するボタンと、
// メインデッキの並べ替え（種別順／Lv昇順／Lv降順）をここに置き、新規デッキ作成画面（ChannelSelectScreen）の
// 右パネルと同じ項目を、デッキ編成に移っても引き続き見られるようにした）
import { useEffect, useState } from 'react'
import { cardAspectRatio, TYPE_LABEL } from '../lib/cardLabels'
import { colorDistribution, levelDistribution, typeDistribution } from '../lib/deckAnalysis'
import { getImageUrl } from '../lib/images'
import type { Card } from '../types/card'
import type { DeckCardEntry } from '../types/deck'
import { DeckCharts } from './DeckCharts'
import { Segmented } from './Segmented'

export type DeckSortOrder = 'type' | 'levelAsc' | 'levelDesc'

const SORT_ORDER_OPTIONS: { value: DeckSortOrder; label: string }[] = [
  { value: 'type', label: '種別順' },
  { value: 'levelAsc', label: 'Lv昇順' },
  { value: 'levelDesc', label: 'Lv降順' },
]

interface AnalysisPanelProps {
  cards: DeckCardEntry[]
  cardsById: Map<string, Card>
  channel: Card | null
  /** デッキで選んでいるチャンネルの印刷違い（イラスト）。未選択なら null（通常版を使う） */
  channelPrintingId: string | null
  /** チャンネルカードの画像を押したとき。かんたん確認用の軽いポップアップ（QuickAddPanel）を開く（2026-12-07） */
  onViewChannel: () => void
  /** チャンネルカードの名前（画像以外の部分）を押したとき。チャンネル選択を開く */
  onChangeChannel: () => void
  sortOrder: DeckSortOrder
  onSortOrderChange: (order: DeckSortOrder) => void
}

export function AnalysisPanel({
  cards,
  cardsById,
  channel,
  channelPrintingId,
  onViewChannel,
  onChangeChannel,
  sortOrder,
  onSortOrderChange,
}: AnalysisPanelProps) {
  const [channelImageUrl, setChannelImageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!channel) {
      setChannelImageUrl(null)
      return
    }
    const printing = channel.printings.find((p) => p.printingId === channelPrintingId) ?? channel.printings[0]
    let cancelled = false
    void getImageUrl(printing.image, 'small').then((url) => {
      if (!cancelled) setChannelImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel, channelPrintingId])

  const levels = levelDistribution(cards, cardsById)
  const types = typeDistribution(cards, cardsById)
  const colors = colorDistribution(cards, cardsById)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-xs font-bold text-text-main sm:gap-3 sm:px-4 sm:py-2 sm:text-sm">
        {channel ? (
          <button
            type="button"
            onClick={onViewChannel}
            aria-label={`${channel.name}の詳細を見る`}
            className="block w-10 shrink-0 overflow-hidden rounded-[4%] sm:w-16"
            style={{ aspectRatio: cardAspectRatio(channel.type) }}
          >
            {channelImageUrl ? (
              <img src={channelImageUrl} alt={channel.name} className="h-full w-full object-cover" />
            ) : (
              <span className="block h-full w-full bg-sky-light" />
            )}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onChangeChannel}
          aria-label={channel ? 'チャンネルを変える' : 'チャンネルカードを変更'}
          className="min-w-0 flex-1 truncate text-left hover:text-secondary"
        >
          {channel ? channel.name : 'チャンネルカードを変更'}
        </button>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-bold text-text-muted">カード種別の枚数</h4>
        <div className="grid grid-cols-3 gap-1.5">
          {types.map(({ type, count }) => (
            <div key={type} className="rounded-md border border-border px-2 py-1.5 text-center">
              <p className="text-[10px] text-text-muted">{TYPE_LABEL[type]}</p>
              <p className="font-display text-sm font-bold text-text-main">{count}枚</p>
            </div>
          ))}
        </div>
      </div>

      <DeckCharts colors={colors} levels={levels} />

      <div>
        <h4 className="mb-2 text-xs font-bold text-text-muted">メインデッキの並べ替え</h4>
        <Segmented value={sortOrder} options={SORT_ORDER_OPTIONS} onChange={onSortOrderChange} />
      </div>
    </div>
  )
}
