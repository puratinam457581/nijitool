// CONTENTS.md 4. トップページ。今回は機能の骨組みのみ（見た目は簡素。本格デザインは第3段階で着手）
import { useEffect, useMemo, useState } from 'react'
import { Lock } from 'lucide-react'
import { db, type ManifestMetaRow, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import { createDeck, sortDecks } from '../lib/decks'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
import { Footer } from '../components/Footer'
import type { NavTab } from '../components/GlobalNav'
import { ImportDeckDialog } from '../components/ImportDeckDialog'

interface FeatureTile {
  label: string
  description: string
  target: NavTab | null
}

const FEATURE_TILES: FeatureTile[] = [
  { label: 'カードリスト', description: 'カードを探す・所持枚数を記録する', target: 'cards' },
  { label: 'デッキ制作', description: 'デッキを組む・書き出す', target: 'decks' },
  { label: '対戦', description: '準備中', target: null },
  { label: '使い方', description: 'ツールの使い方を見る', target: 'guide' },
]

interface HomeScreenProps {
  onNavigate: (tab: NavTab) => void
  onOpenDeck: (deckId: string) => void
  /** URL `#deck=コード` を開いたときのデッキコード。読み込みの小窓を自動で開いた後は、呼び出し側で消すこと */
  pendingDeckCode?: string | null
  onPendingDeckCodeConsumed?: () => void
}

export function HomeScreen({ onNavigate, onOpenDeck, pendingDeckCode, onPendingDeckCodeConsumed }: HomeScreenProps) {
  const [decks, setDecks] = useState<Deck[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [manifestMeta, setManifestMeta] = useState<ManifestMetaRow | null>(null)
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false)
  const [selectedChannelCardId, setSelectedChannelCardId] = useState<string | null>(null)
  const [importDialogCode, setImportDialogCode] = useState<string | null>(null)

  useEffect(() => {
    void db.decks.toArray().then(setDecks)
    void db.cards.toArray().then(setCards)
    void db.productMeta.toArray().then((rows) => setProducts(rows.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))))
    void db.manifestMeta.get('main').then((row) => setManifestMeta(row ?? null))
    void db.ownedCounts.toArray().then(setOwnedCounts)
  }, [])

  useEffect(() => {
    if (!pendingDeckCode) return
    setImportDialogCode(pendingDeckCode)
    onPendingDeckCodeConsumed?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDeckCode])

  const cardsById = useMemo(() => {
    const map = new Map<string, Card>()
    for (const card of cards) map.set(card.id, card)
    return map
  }, [cards])

  const channels = useMemo(() => cards.filter((card) => card.type === 'channel'), [cards])
  const recentDecks = useMemo(() => sortDecks(decks, 'updatedAt').slice(0, 3), [decks])
  const selectedChannelCard = selectedChannelCardId ? (cardsById.get(selectedChannelCardId) ?? null) : null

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

  async function handleCreateDeck(channelId: string | null) {
    const deck = await createDeck(channelId)
    setIsChannelDialogOpen(false)
    onOpenDeck(deck.id)
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background">
      {/* HERO */}
      <section className="bg-sky-gradient px-6 py-12 text-center text-white sm:py-16">
        <h1 className="text-3xl font-black italic sm:text-5xl">7色のデッキを、ここから。</h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-white/85 sm:text-base">
          にじななのカードを調べて、デッキを組んで、書き出す。NIJITOOLはそれだけに集中した個人製作のファンツールです。
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setIsChannelDialogOpen(true)}
            className="rounded-full bg-white px-6 py-3 text-sm font-bold text-primary hover:brightness-95"
          >
            デッキを作る
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cards')}
            className="rounded-full border border-white/70 px-6 py-3 text-sm font-bold text-white hover:bg-white/10"
          >
            カードを探す
          </button>
        </div>
      </section>

      {/* FEATURES */}
      <section className="px-4 py-8 sm:px-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {FEATURE_TILES.map((tile) => (
            <button
              key={tile.label}
              type="button"
              disabled={tile.target === null}
              onClick={() => tile.target && onNavigate(tile.target)}
              className={`panel flex flex-col items-start gap-1 p-4 text-left ${
                tile.target === null ? 'cursor-not-allowed opacity-50' : 'hover:brightness-[0.98]'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-bold text-text-main">{tile.label}</span>
                {tile.target === null && <Lock className="size-4 text-text-muted" />}
              </div>
              <span className="text-xs text-text-muted">{tile.description}</span>
            </button>
          ))}
        </div>
      </section>

      {/* QUICK ACCESS */}
      <section className="px-4 py-8 sm:px-8">
        <h2 className="mb-3 font-display text-lg font-extrabold italic text-primary">QUICK ACCESS</h2>
        {recentDecks.length === 0 ? (
          <div className="panel flex flex-col items-center gap-3 p-8 text-text-muted">
            <p>まだデッキがありません</p>
            <button
              type="button"
              onClick={() => setIsChannelDialogOpen(true)}
              className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:brightness-110"
            >
              新しいデッキ
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {recentDecks.map((deck) => {
              const channel = deck.channelId ? cardsById.get(deck.channelId) : undefined
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => onOpenDeck(deck.id)}
                  className="panel p-4 text-left hover:brightness-[0.98]"
                >
                  <p className="font-bold text-text-main">{deck.name || '名前未設定のデッキ'}</p>
                  <p className="mt-1 text-xs text-text-muted">{channel?.name ?? 'チャンネル未選択'}</p>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* NEWS */}
      <section className="px-4 py-8 sm:px-8">
        <h2 className="mb-3 font-display text-lg font-extrabold italic text-primary">NEWS</h2>
        <div className="panel p-4 text-sm text-text-main">
          <p>
            カードデータ版: <span className="font-bold">{manifestMeta?.version ?? '-'}</span>
          </p>
          <p className="mt-1 text-text-muted">
            収録弾: {products.length > 0 ? products.map((product) => product.name).join('、') : '-'}
          </p>
          <p className="mt-1 text-text-muted">
            最終更新日: {manifestMeta ? new Date(manifestMeta.updatedAt).toLocaleDateString('ja-JP') : '-'}
          </p>
        </div>
      </section>

      {/* 下部の呼びかけ */}
      <section className="bg-sky-gradient px-6 py-10 text-center text-white">
        <p className="font-bold">さあ、デッキを組んでみましょう</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setIsChannelDialogOpen(true)}
            className="rounded-full bg-white px-6 py-3 text-sm font-bold text-primary hover:brightness-95"
          >
            デッキを作る
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cards')}
            className="rounded-full border border-white/70 px-6 py-3 text-sm font-bold text-white hover:bg-white/10"
          >
            カードを探す
          </button>
        </div>
      </section>

      <Footer dataVersion={manifestMeta?.version} onOpenGuide={() => onNavigate('guide')} />

      {isChannelDialogOpen && (
        <ChannelSelectDialog
          channels={channels}
          onSelect={(channelId) => void handleCreateDeck(channelId)}
          onViewDetail={(cardId) => setSelectedChannelCardId(cardId)}
          onClose={() => setIsChannelDialogOpen(false)}
        />
      )}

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

      {importDialogCode !== null && (
        <ImportDeckDialog
          cardsById={cardsById}
          initialCode={importDialogCode}
          onImported={(deckId) => {
            setImportDialogCode(null)
            onOpenDeck(deckId)
          }}
          onClose={() => setImportDialogCode(null)}
        />
      )}
    </div>
  )
}
