import { useEffect, useMemo, useState } from 'react'
import { liveQuery } from 'dexie'
import { ArrowRight, BookOpen, ChevronRight, History, Layers, Plus, Search } from 'lucide-react'
import { db, type ManifestMetaRow, type ProductMetaRow } from '../lib/db'
import { getImageUrl } from '../lib/images'
import { sortDecks } from '../lib/decks'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { ClassBadge } from '../components/ClassBadge'
import { ColorDots } from '../components/ColorDots'
import { Footer } from '../components/Footer'
import { DeckSky, FeatureTour } from '../components/DeckSky'
import './deckSky.css'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import type { NavTab } from '../components/GlobalNav'
import { ImportDeckDialog } from '../components/ImportDeckDialog'

interface HomeScreenProps {
  onNavigate: (tab: NavTab) => void
  onOpenDeck: (deckId: string) => void
  onStartCreateDeck: () => void
  /** URL `#deck=コード` を開いたときのデッキコード。読み込みの小窓を自動で開いた後は、呼び出し側で消すこと */
  pendingDeckCode?: string | null
  onPendingDeckCodeConsumed?: () => void
}

export function HomeScreen({
  onNavigate,
  onOpenDeck,
  onStartCreateDeck,
  pendingDeckCode,
  onPendingDeckCodeConsumed,
}: HomeScreenProps) {
  const [ready, setReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [decks, setDecks] = useState<Deck[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [manifestMeta, setManifestMeta] = useState<ManifestMetaRow | null>(null)
  const [importDialogCode, setImportDialogCode] = useState<string | null>(null)

  useEffect(() => {
    const subscription = liveQuery(() => db.decks.toArray()).subscribe({ next: setDecks, error: () => setLoadFailed(true) })
    void Promise.all([db.cards.toArray(), db.productMeta.toArray(), db.manifestMeta.get('main')])
      .then(([all, rows, meta]) => {
        setCards(all)
        setProducts(rows.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)))
        setManifestMeta(meta ?? null)
        setReady(true)
      }).catch(() => setLoadFailed(true))
    return () => subscription.unsubscribe()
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

  const recentDecks = useMemo(() => sortDecks(decks, 'updatedAt').slice(0, 3), [decks])

  const latestProductId = useMemo(() => {
    if (products.length === 0) return null
    return products.reduce((latest, product) => (product.releaseDate > latest.releaseDate ? product : latest)).id
  }, [products])

  if (loadFailed) return <p className="p-6" role="alert">ホームを読み込めませんでした。ページを再読み込みしてください。</p>
  if (!ready) return <ScreenSkeleton />

  return (
    <div className="dashboard flex h-full flex-col overflow-y-auto bg-white">
      <section className="product-hero">
        <div className="hero-layout">
          <div className="hero-text">
            <div className="hero-label"><i/>にじなな カード＆デッキツール</div>
            <h1>NIJITOOL</h1>
            <div className="hero-actions">
              <button onClick={() => onNavigate('cards')}><Search/>カードを探す</button>
              <button onClick={onStartCreateDeck}><Plus/>新しいデッキ</button>
            </div>
            <div className="hero-links">
              <button onClick={() => onNavigate('guide')}><BookOpen/>使い方を見る</button>
              {recentDecks.length > 0 && <button onClick={() => onOpenDeck(recentDecks[0].id)}>
                <History/>前回のデッキを開く
              </button>}
            </div>
          </div>
          <DeckSky />
        </div>
      </section>
      <div className="home-body">
        <FeatureTour onNavigate={onNavigate} />
        {recentDecks.length > 0 && <section>
          <div className="section-kicker">QUICK ACCESS</div>
          <div className="mb-4 flex items-center justify-between">
            <h2>最近のデッキ</h2>
            <button className="flex items-center text-sm font-bold text-secondary" onClick={() => onNavigate('decks')}>すべて見る<ChevronRight size={16}/></button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {recentDecks.map(deck => <RecentDeckTile key={deck.id}
              deckName={deck.name || '名前未設定のデッキ'}
              count={deck.cards.reduce((sum, entry) => sum + entry.count, 0)}
              channel={cardsById.get(deck.channelId ?? '') ?? null}
              channelPrintingId={deck.channelPrintingId ?? null}
              onOpen={() => onOpenDeck(deck.id)} />)}
          </div>
        </section>}
        <HomeData manifestMeta={manifestMeta} products={products} cards={cards} latestProductId={latestProductId} />
      </div>
      <section className="guide-entry">
        <h2>NIJITOOLの使い方</h2>
        <p>カードの登録からデッキの共有、端末間の同期まで。</p>
        <button onClick={() => onNavigate('guide')}>ガイドを読む<ArrowRight size={18}/></button>
      </section>
      <Footer dataVersion={manifestMeta?.version} onOpenGuide={() => onNavigate('guide')} />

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

function RecentDeckTile({
  deckName,
  count,
  channel,
  channelPrintingId,
  onOpen,
}: {
  deckName: string
  count: number
  channel: Card | null
  channelPrintingId: string | null
  onOpen: () => void
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!channel) {
      setImageUrl(null)
      return
    }
    const printing = channel.printings.find((p) => p.printingId === channelPrintingId) ?? channel.printings[0]
    let cancelled = false
    void getImageUrl(printing.image, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel, channelPrintingId])

  return (
    <button type="button" onClick={onOpen} className="recent-tile panel flex items-center gap-3 p-4 text-left hover:brightness-[0.98]">
      <div className="size-16 shrink-0 overflow-hidden rounded-md bg-surface">
        {imageUrl ? (
          <img src={imageUrl} alt={channel?.name ?? ''} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-text-muted"><Layers size={22}/></div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate font-bold text-text-main">{deckName}</p>
        {channel ? <ClassBadge classes={channel.classes} /> : <span className="text-xs text-text-muted">チャンネル未選択</span>}
        {channel && <ColorDots colors={channel.colors} />}
      </div>
      <p className="font-display text-lg font-bold text-primary">
        {count}
        <span className="text-xs text-text-muted">/50</span>
      </p>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* DATA（CONTENTS.md 4-4・docs/design見本の.data） */

function HomeData({
  manifestMeta,
  products,
  cards,
  latestProductId,
}: {
  manifestMeta: ManifestMetaRow | null
  products: ProductMetaRow[]
  cards: Card[]
  latestProductId: string | null
}) {
  return (
    <section>
      <div>
        <div className="section-kicker">DATA</div>
        <h2 className="mb-4">収録データ</h2>
        <div className="catalog">
          <div className="grid grid-cols-1 bg-surface lg:grid-cols-[240px_minmax(0,1fr)]">
            <div className="flex flex-wrap justify-between gap-3 bg-sky-light p-5 text-primary lg:flex-col">
              <div className="flex flex-col gap-1">
                <span className="font-latin text-xs font-bold tracking-widest text-text-muted">カードデータ版</span>
                <span className="font-display text-xl font-extrabold italic">{manifestMeta?.version ?? '-'}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-latin text-xs font-bold tracking-widest text-text-muted">収録枚数</span>
                <span className="font-display text-xl font-bold tabular-nums">
                  {cards.length}
                  <span className="ml-1 text-sm font-bold">枚</span>
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-latin text-xs font-bold tracking-widest text-text-muted">最終更新</span>
                <span className="font-display text-xl font-bold tabular-nums">
                  {manifestMeta ? new Date(manifestMeta.updatedAt).toLocaleDateString('ja-JP') : '-'}
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-8">
              <div className="grid grid-cols-[1fr_auto] gap-4 border-b-2 border-primary pb-2 font-latin text-xs font-bold tracking-widest text-text-muted md:grid-cols-[90px_minmax(0,1fr)_110px_64px]">
                <span className="hidden md:inline">商品</span>
                <span>商品名</span>
                <span className="hidden text-right md:inline">発売日</span>
                <span className="text-right">枚数</span>
              </div>
              {products.length === 0 ? (
                <p className="py-6 text-sm text-text-muted">まだデータがありません</p>
              ) : (
                products.map((product) => {
                  const count = cards.filter((card) => card.products.includes(product.id)).length
                  return (
                    <div
                      key={product.id}
                      className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border py-3 last:border-0 md:grid-cols-[90px_minmax(0,1fr)_110px_64px]"
                    >
                      <span className="hidden font-latin text-sm font-bold text-primary md:inline">{product.id}</span>
                      <span className="flex items-center gap-2 text-sm font-bold text-text-main">
                        {product.name}
                        {product.id === latestProductId && (
                          <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-white">最新</span>
                        )}
                      </span>
                      <span className="hidden text-right font-latin text-sm text-text-muted md:inline">
                        {new Date(product.releaseDate).toLocaleDateString('ja-JP')}
                      </span>
                      <span className="text-right font-display text-sm font-bold text-primary">{count}枚</span>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
