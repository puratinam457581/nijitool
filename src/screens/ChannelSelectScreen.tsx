// 新規デッキ作成の入口（参考ツールの「先にチャンネルカードを選んでください」画面に配置を合わせた全面ページ）。
// デッキ編成画面（DeckEditScreen）と同じ右パネル（デッキ名・チャンネルカード・Lv分布・カード種別の枚数・メインデッキ）を
// 選択前の状態で見せ、チャンネルカードを選ぶとその場でデッキを作成してデッキ編成画面へ進む。
// 既存デッキの「チャンネルカードを変更」は、今まで通り軽量な ChannelSelectDialog（モーダル）のまま
import { useEffect, useMemo, useState } from 'react'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { COLOR_LABEL, TYPE_LABEL } from '../lib/cardLabels'
import { colorDistribution, levelDistribution, typeDistribution } from '../lib/deckAnalysis'
import { db, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import { createDeck } from '../lib/decks'
import type { Card, Color } from '../types/card'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { ChannelGrid } from '../components/ChannelGrid'

const COLOR_CLASS: Record<Color, string> = {
  R: 'bg-nj-r',
  O: 'bg-nj-o',
  Y: 'bg-nj-y',
  G: 'bg-nj-g',
  B: 'bg-nj-b',
  I: 'bg-nj-i',
  V: 'bg-nj-v',
}

interface ChannelSelectScreenProps {
  onCreated: (deckId: string) => void
  onCancel: () => void
}

export function ChannelSelectScreen({ onCreated, onCancel }: ChannelSelectScreenProps) {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [name, setName] = useState('')
  const [selectedChannelCardId, setSelectedChannelCardId] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  useEffect(() => {
    void Promise.all([db.cards.toArray(), db.productMeta.toArray(), db.ownedCounts.toArray()]).then(
      ([cardRows, productRows, ownedRows]) => {
        setCards(cardRows)
        setProducts(productRows)
        setOwnedCounts(ownedRows)
      },
    )
  }, [])

  const cardsById = useMemo(() => {
    const map = new Map<string, Card>()
    for (const card of cards ?? []) map.set(card.id, card)
    return map
  }, [cards])

  const productNameById = useMemo(() => {
    const map = new Map<string, ProductMetaRow>()
    for (const product of products) map.set(product.id, product)
    return map
  }, [products])

  const ownedCountByPrintingId = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of ownedCounts) map.set(row.printingId, row.count)
    return map
  }, [ownedCounts])

  function handleOwnedCountChange(printingId: string, count: number) {
    setOwnedCounts((previous) => {
      const next = previous.filter((row) => row.printingId !== printingId)
      next.push({ printingId, count })
      return next
    })
  }

  const channels = useMemo(() => (cards ?? []).filter((card) => card.type === 'channel'), [cards])
  const selectedChannelCard = selectedChannelCardId ? (cardsById.get(selectedChannelCardId) ?? null) : null

  // まだデッキが無い（0枚の）状態のLv分布・カード種別の枚数・持つ色。デッキ編成画面（AnalysisPanel）と同じ関数で計算し、見た目を揃える
  const levels = useMemo(() => levelDistribution([], cardsById), [cardsById])
  const types = useMemo(() => typeDistribution([], cardsById), [cardsById])
  const colors = useMemo(() => colorDistribution([], cardsById), [cardsById])

  async function handleSelect(channelId: string | null) {
    if (isCreating) return
    setIsCreating(true)
    const channelPrintingId = channelId ? (cardsById.get(channelId)?.printings[0]?.printingId ?? null) : null
    const deck = await createDeck(channelId, name, channelPrintingId)
    onCreated(deck.id)
  }

  if (cards === null) {
    return <ScreenSkeleton />
  }

  return (
    <div className="flex h-full flex-col bg-background sm:flex-row">
      <div className="flex min-h-0 flex-1 flex-col border-b border-border sm:w-3/5 sm:border-b-0 sm:border-r">
        <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full px-2 py-1 text-sm font-bold text-text-muted hover:text-primary"
          >
            ← デッキ一覧に戻る
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <h2 className="mb-1 text-base font-bold text-text-main">先にチャンネルカードを選んでください（{channels.length}枚）</h2>
          <p className="mb-4 text-sm text-text-muted">チャンネルカードを選ぶと、そのクラスのカードでデッキを組めるようになります</p>
          <ChannelGrid
            channels={channels}
            useCardListSize
            onSelect={(channelId) => void handleSelect(channelId)}
            onViewDetail={(cardId) => setSelectedChannelCardId(cardId)}
          />
          {/* [スマホ用] 右のデッキ名・Lv分布等のパネルは選ぶまで無意味な0表示が長く続きスクロールの邪魔になるため、
              スマホ幅では丸ごと非表示にする（sm:hiddenの下のパネル）。「指定せずに作る」だけはここに複製して残す */}
          <button
            type="button"
            onClick={() => void handleSelect(null)}
            className="mt-4 block text-xs font-bold text-secondary hover:underline sm:hidden"
          >
            チャンネルを指定せずに作る
          </button>
        </div>
      </div>

      <div className="hidden w-full shrink-0 flex-col gap-5 p-4 sm:flex sm:w-[280px]">
        <div>
          <label className="mb-1 block text-xs font-bold text-text-muted">デッキ名</label>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="無題のデッキ"
            maxLength={30}
            className="w-full rounded-md border border-border px-3 py-2 text-sm text-text-main outline-none focus:border-secondary"
          />
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-text-muted">デッキコード</p>
          <p className="text-sm text-text-muted">デッキ作成後に表示されます</p>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-text-muted">チャンネルカード</p>
          <p className="text-sm text-text-muted">未選択</p>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-text-muted">Lv分布</p>
          <div className="grid grid-cols-8 gap-1 text-center">
            {levels.map(({ level, count }) => (
              <span key={level} className="font-display text-sm font-bold text-text-main">
                {count}
              </span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-8 gap-1 text-center text-[10px] text-text-muted">
            {levels.map(({ level }) => (
              <span key={level}>{level}</span>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-text-muted">カード種別の枚数</p>
          <div className="grid grid-cols-3 gap-1.5">
            {types.map(({ type, count }) => (
              <div key={type} className="rounded-md border border-border px-2 py-1.5 text-center">
                <p className="text-[10px] text-text-muted">{TYPE_LABEL[type]}</p>
                <p className="font-display text-sm font-bold text-text-main">{count}枚</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-text-muted">持つ色</p>
          <div className="flex gap-2">
            {colors.map(({ color, count }) => (
              <div key={color} className="flex flex-col items-center gap-1">
                <span
                  title={COLOR_LABEL[color]}
                  className={`size-5 rounded-full ${count === 0 ? 'opacity-30' : ''} ${COLOR_CLASS[color]} ${color === 'Y' ? 'border border-nj-y-border' : ''}`}
                />
                <span className="text-[10px] text-text-muted">{count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between">
          <p className="text-xs font-bold text-text-muted">メインデッキ</p>
          <p className="font-display text-lg font-bold text-text-main">
            0<span className="text-sm font-normal text-text-muted">/50枚</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSelect(null)}
          className="text-xs font-bold text-secondary hover:underline"
        >
          チャンネルを指定せずに作る
        </button>
      </div>

      {selectedChannelCard && (
        <CardDetailDialog
          card={selectedChannelCard}
          orderedCards={channels}
          cardsById={cardsById}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onOwnedCountChange={handleOwnedCountChange}
          onSelectCard={setSelectedChannelCardId}
          onTagClick={() => {}}
          onClose={() => setSelectedChannelCardId(null)}
        />
      )}
    </div>
  )
}
