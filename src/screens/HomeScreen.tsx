// CONTENTS.md 4. トップページ。docs/design/の見本（HERO・FEATURES・DATA・CTA）を元にReact+Tailwindで作り直した本格デザイン
import { useEffect, useMemo, useState } from 'react'
import { Lock } from 'lucide-react'
import { cardAspectRatio } from '../lib/cardLabels'
import { db, type ManifestMetaRow, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import { getImageUrl } from '../lib/images'
import { createDeck, sortDecks } from '../lib/decks'
import type { Card, CardClass } from '../types/card'
import type { Deck } from '../types/deck'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
import { ClassBadge } from '../components/ClassBadge'
import { ColorDots } from '../components/ColorDots'
import { Footer } from '../components/Footer'
import type { NavTab } from '../components/GlobalNav'
import { ImportDeckDialog } from '../components/ImportDeckDialog'

// 7色（docs/design見本のバッジの「順に灯る」演出用。クラス名は文字列として書いておく必要がある＝Tailwindが検出できるように）
const SEVEN_COLOR_BG = ['bg-nj-r', 'bg-nj-o', 'bg-nj-y', 'bg-nj-g', 'bg-nj-b', 'bg-nj-i', 'bg-nj-v']
const SEVEN_COLOR_BORDER = [
  'border-nj-r',
  'border-nj-o',
  'border-nj-y-border',
  'border-nj-g',
  'border-nj-b',
  'border-nj-i',
  'border-nj-v',
]

interface FeatureItem {
  no: string
  title: string
  body: string
  target: NavTab | null
  reverse: boolean
  shot: 'list' | 'deck' | 'battle' | 'guide'
}

// CONTENTS.md 4-2. 機能の入口（FEATURES）
const FEATURES: FeatureItem[] = [
  { no: '01', title: 'カードリスト', body: '全カードを検索・絞り込み。所持枚数も記録できる', target: 'cards', reverse: false, shot: 'list' },
  { no: '02', title: 'デッキ制作', body: 'チャンネルを選んで50枚を組む。ルールは自動でチェック', target: 'decks', reverse: true, shot: 'deck' },
  { no: '03', title: '対戦', body: '組んだデッキで対戦', target: null, reverse: false, shot: 'battle' },
  { no: '04', title: '使い方', body: 'はじめての方へ。ひと通りの使い方をまとめて紹介', target: 'guide', reverse: true, shot: 'guide' },
]

interface HomeScreenProps {
  onNavigate: (tab: NavTab) => void
  onOpenDeck: (deckId: string) => void
  /** URL `#deck=コード` を開いたときのデッキコード。読み込みの小窓を自動で開いた後は、呼び出し側で消すこと */
  pendingDeckCode?: string | null
  onPendingDeckCodeConsumed?: () => void
  /** 変更メモ・誤りメモ保存時のトースト表示用。省略可 */
  onShowToast?: (message: string) => void
}

export function HomeScreen({
  onNavigate,
  onOpenDeck,
  pendingDeckCode,
  onPendingDeckCodeConsumed,
  onShowToast,
}: HomeScreenProps) {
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
  // FEATURESの見本演出（装飾）用に、本物のカード画像を少数だけ借りる。読み込み中は色ブロックのままにする
  const mockCards = useMemo(() => cards.filter((card) => card.type !== 'channel').slice(0, 10), [cards])
  // HEROの浮かせるカード2枚（docs/design見本の.fcardに実カードを入れたもの。2026-12-07）。指定の印刷違いまで合わせる。実データに無いとき（ダミーデータ等）は表示しない
  const heroFeatureCards = useMemo<[FeatureCardRef | undefined, FeatureCardRef | undefined]>(
    () => [
      toFeatureCardRef(cardsById.get('NJ-BP01-008'), 'NJ-BP01-008-S2'),
      toFeatureCardRef(cardsById.get('NJ-BP01-085'), 'NJ-BP01-085'),
    ],
    [cardsById],
  )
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

  const latestProductId = useMemo(() => {
    if (products.length === 0) return null
    return products.reduce((latest, product) => (product.releaseDate > latest.releaseDate ? product : latest)).id
  }, [products])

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

  const openChannelDialog = () => setIsChannelDialogOpen(true)
  const browseCards = () => onNavigate('cards')

  return (
    <div className="home-anim flex h-full flex-col overflow-y-auto bg-background">
      <HomeHero onCreateDeck={openChannelDialog} onBrowseCards={browseCards} featureCards={heroFeatureCards} />
      <HomeFeatures onNavigate={onNavigate} mockCards={mockCards} />
      <HomeQuickAccess
        recentDecks={recentDecks}
        cardsById={cardsById}
        onOpenDeck={onOpenDeck}
        onCreateDeck={openChannelDialog}
      />
      <HomeData manifestMeta={manifestMeta} products={products} cards={cards} latestProductId={latestProductId} />
      <HomeCta onCreateDeck={openChannelDialog} onBrowseCards={browseCards} />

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
          onMistakeNoteSaved={onShowToast}
          onChangeNoteSaved={onShowToast}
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

/* ------------------------------------------------------------------ */
/* HERO（CONTENTS.md 4-1・docs/design見本の.hero） */

/** HEROに浮かせる実カード1枚分の指定（カード＋どの印刷違いを使うか） */
interface FeatureCardRef {
  card: Card
  printingId: string
}

function toFeatureCardRef(card: Card | undefined, printingId: string): FeatureCardRef | undefined {
  return card ? { card, printingId } : undefined
}

function HomeHero({
  onCreateDeck,
  onBrowseCards,
  featureCards,
}: {
  onCreateDeck: () => void
  onBrowseCards: () => void
  featureCards: [FeatureCardRef | undefined, FeatureCardRef | undefined]
}) {
  return (
    <section
      className="relative shrink-0 overflow-hidden bg-sky-gradient"
      style={{ clipPath: 'polygon(0 0, 100% 0, 100% 82%, 0 100%)' }}
    >
      <div className="absolute inset-0 bg-grid-lines" aria-hidden="true" />
      <div
        className="absolute inset-x-[-40%] top-1/3 h-28 -rotate-[16deg] overflow-hidden opacity-70"
        aria-hidden="true"
      >
        <div className="animate-streak h-full w-[220%] bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      </div>

      <div className="relative mx-auto flex min-h-[100svh] max-w-[1280px] flex-col justify-center gap-10 px-6 py-20 sm:min-h-0 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-12 sm:py-28 lg:px-16">
        <div className="animate-rise relative z-10 flex max-w-2xl flex-col gap-6">
          <HeroBadge />

          <h1 className="text-hero-outline text-[2.25rem] font-black leading-[1.3] text-white sm:text-[3rem]">
            <SevenBadge />
            <br className="hidden sm:block" />
            のデッキを、ここから。
          </h1>

          <p className="text-base font-bold text-white [text-shadow:0_1px_8px_rgba(11,43,76,0.35)] sm:text-lg">
            カードを探して、組んで、どこへでも持ち歩く。にじななのためのデッキツール。
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onCreateDeck}
              className="flex h-14 items-center gap-3 rounded-full bg-primary px-8 text-base font-bold text-white shadow-[0_10px_24px_rgba(11,43,76,0.35)] hover:brightness-110"
            >
              デッキを作る <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              onClick={onBrowseCards}
              className="flex h-14 items-center rounded-full border-2 border-white bg-white/0 px-8 text-base font-bold text-white hover:bg-white/15"
            >
              カードを探す
            </button>
          </div>

          <p className="text-xs font-medium text-sky-light">データは端末の中だけに保存されます。登録不要で今すぐ使えます</p>
        </div>

        <div className="relative z-10 hidden w-full max-w-[640px] shrink-0 sm:block">
          <HeroMock />
          <FloatingFeatureCard
            feature={featureCards[0]}
            wrapClassName="-right-[5%] -top-[16%] z-20 w-[21%]"
            rotateClassName="rotate-[11deg]"
          />
          <FloatingFeatureCard
            feature={featureCards[1]}
            wrapClassName="-bottom-[13%] left-[4%] z-20 w-[30%]"
            rotateClassName="-rotate-[9deg]"
            delayStyle={{ animationDelay: '0.4s' }}
          />
        </div>
        <div className="relative z-10 w-full max-w-[360px] self-center sm:hidden">
          <HeroMock compact />
        </div>
      </div>
    </section>
  )
}

function HeroBadge() {
  return (
    <div
      className="flex w-fit items-center gap-3 bg-white px-4 py-2"
      style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)' }}
    >
      <span className="flex gap-1">
        {SEVEN_COLOR_BG.map((colorClass, index) => (
          <span
            key={colorClass}
            className={`animate-lit block h-2 w-3 -skew-x-[24deg] ${colorClass}`}
            style={{ animationDelay: `${index * 90}ms` }}
          />
        ))}
      </span>
      <span className="font-display text-lg font-extrabold italic text-primary">NIJITOOL</span>
    </div>
  )
}

/** HEROメインコピー先頭の「7色」。白い斜めの箱に青い文字で入れる（docs/design見本の.seven） */
function SevenBadge() {
  return (
    <span
      className="mr-2 inline-flex -skew-x-[10deg] items-baseline bg-white px-3 py-0.5 align-baseline shadow-[6px_6px_0_var(--color-primary)]"
      style={{ textShadow: 'none', WebkitTextStroke: '0' }}
    >
      <span className="skew-x-[10deg] font-display text-[2.25rem] font-extrabold italic text-secondary sm:text-[3.75rem]">
        7
      </span>
      <span className="skew-x-[10deg] text-[2rem] font-black text-secondary sm:text-[3rem]">色</span>
    </span>
  )
}

/** ミニチュア演出用に、本物のカード画像を1枚だけ読み込んで表示する。読み込めない間は色ブロックのまま */
function MiniCardImage({ card, colorClass }: { card?: Card; colorClass: string }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!card) {
      setImageUrl(null)
      return
    }
    let cancelled = false
    void getImageUrl(card.printings[0].image, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [card])

  return (
    <span
      className={`block overflow-hidden rounded-[2px] ${imageUrl ? '' : `${colorClass} opacity-80`}`}
      style={{ aspectRatio: card ? cardAspectRatio(card.type) : '63 / 88' }}
    >
      {imageUrl && <img src={imageUrl} alt={card?.name ?? ''} className="h-full w-full object-cover" />}
    </span>
  )
}

/**
 * ツール画面のミニチュア（装飾。docs/design見本の.mock＝デッキ編成画面寄りの見た目）。
 * 2026-12-07: デッキ欄・候補欄とも本物のカード画像は一切使わない（空のデッキ欄＋抽象的な色ブロックのみ）方針に戻した。
 * 浮かせる2枚（FloatingFeatureCard）だけが本物のカード画像を使う
 */
function HeroMock({ compact = false }: { compact?: boolean }) {
  const gridColsClass = compact ? 'grid-cols-5' : 'grid-cols-10'
  const slotCount = compact ? 15 : 50
  const candidateCount = 8
  return (
    <div
      className={`overflow-hidden rounded-lg bg-surface shadow-[0_30px_60px_rgba(11,43,76,0.4)] ${compact ? '' : 'rotate-[3deg]'}`}
    >
      <div className="flex h-7 items-center gap-1.5 bg-sky-light px-3">
        <span className="size-2 rounded-full bg-empty-slot-border" />
        <span className="size-2 rounded-full bg-empty-slot-border" />
        <span className="size-2 rounded-full bg-empty-slot-border" />
        <span className="ml-3 rounded-full bg-surface px-3 py-0.5 font-latin text-[10px] font-semibold text-text-muted">
          nijitool / decks / edit
        </span>
      </div>
      <div className="flex h-8 items-center gap-2 bg-primary px-3">
        <span className="h-5 w-[14px] shrink-0 rounded-[2px] border border-white bg-secondary" />
        <span className="flex-1 truncate text-xs font-bold text-white">無題のデッキ</span>
        <span className="font-display text-sm font-bold text-white">
          0<span className="text-white/60">/50</span>
        </span>
      </div>
      <div className={`grid gap-2 p-3 ${compact ? '' : 'grid-cols-[1fr_auto]'}`}>
        <div className={`grid gap-1.5 ${gridColsClass}`}>
          {Array.from({ length: slotCount }, (_, index) => index).map((index) => (
            <span
              key={index}
              className="rounded-[2px] border border-dashed border-empty-slot-border bg-background"
              style={{ aspectRatio: '63 / 88' }}
            />
          ))}
        </div>
        {!compact && (
          <div className="flex w-24 shrink-0 flex-col gap-1.5 border-l border-border pl-2">
            <span className="text-[9px] font-bold text-nowrap text-text-muted">絞り込み2 ↑↓Lv順</span>
            <div className="grid grid-cols-2 gap-1.5">
              {Array.from({ length: candidateCount }, (_, index) => index).map((index) => (
                <span
                  key={index}
                  className={`rounded-[2px] opacity-80 ${SEVEN_COLOR_BG[index % SEVEN_COLOR_BG.length]}`}
                  style={{ aspectRatio: '63 / 88' }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** HEROに浮かせる実カード2枚（docs/design見本の.fcardに、本物のカード画像を入れたもの。2026-12-07）。指定した印刷違い（parallel等）まで指定どおりに表示する。画像が読み込めるまでは何も出さない */
function FloatingFeatureCard({
  feature,
  wrapClassName,
  rotateClassName,
  delayStyle,
}: {
  feature?: FeatureCardRef
  wrapClassName: string
  rotateClassName: string
  delayStyle?: { animationDelay: string }
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const printing = feature?.card.printings.find((p) => p.printingId === feature.printingId) ?? feature?.card.printings[0]

  useEffect(() => {
    if (!printing) {
      setImageUrl(null)
      return
    }
    let cancelled = false
    void getImageUrl(printing.image, 'large').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [printing])

  if (!feature || !imageUrl) return null

  return (
    <div className={`absolute ${wrapClassName} ${rotateClassName}`}>
      <div className="animate-float" style={delayStyle}>
        <div
          className="overflow-hidden rounded-xl border-[3px] border-white bg-white shadow-[0_22px_44px_rgba(11,43,76,0.4)]"
          style={{ aspectRatio: cardAspectRatio(feature.card.type) }}
        >
          <img src={imageUrl} alt={feature.card.name} className="h-full w-full object-cover" />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* FEATURES（CONTENTS.md 4-2・docs/design見本の.features） */

function HomeFeatures({ onNavigate, mockCards }: { onNavigate: (tab: NavTab) => void; mockCards: Card[] }) {
  return (
    <section className="relative shrink-0 px-6 py-16 sm:px-12 sm:py-24 lg:px-16">
      <div className="mx-auto max-w-[1280px]">
        <div className="flex flex-col gap-2">
          <div className="flex items-end gap-4">
            <span className="font-display text-3xl font-extrabold italic text-primary sm:text-5xl">FEATURES</span>
            <span className="mb-1.5 h-0.5 flex-1 bg-primary" />
          </div>
          <h2 className="text-xl font-bold text-text-main sm:text-2xl">できること</h2>
        </div>

        <div className="mt-10 flex flex-col gap-14 sm:gap-20">
          {FEATURES.map((feature) => (
            <div
              key={feature.no}
              className={`flex flex-col gap-6 sm:items-center sm:gap-14 ${
                feature.reverse ? 'sm:flex-row-reverse' : 'sm:flex-row'
              } ${feature.target === null ? 'opacity-60' : ''}`}
            >
              <div
                className={`flex flex-1 flex-col justify-center gap-3 ${
                  feature.reverse ? 'sm:items-end sm:text-right' : ''
                }`}
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-display text-5xl font-extrabold italic text-secondary sm:text-7xl">
                    {feature.no}
                  </span>
                  <span className="font-latin text-xs font-bold tracking-widest text-text-muted">POINT</span>
                </div>
                <h3 className="flex items-center gap-3 text-xl font-bold text-primary sm:text-2xl">
                  {feature.title}
                  {feature.target === null && (
                    <span className="flex items-center gap-1 rounded-sm bg-text-muted px-2 py-0.5 text-xs font-bold text-white">
                      <Lock className="size-3" />
                      準備中
                    </span>
                  )}
                </h3>
                <p className="max-w-xl text-base text-text-main">{feature.body}</p>
                {feature.target !== null && (
                  <button
                    type="button"
                    onClick={() => onNavigate(feature.target!)}
                    className="mt-2 flex w-fit items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-white hover:brightness-110"
                  >
                    {feature.title}へ <span aria-hidden="true">→</span>
                  </button>
                )}
              </div>

              <div className="panel w-full shrink-0 p-4 sm:w-[44%] sm:max-w-[480px]">
                <FeatureShot kind={feature.shot} mockCards={mockCards} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FeatureShot({ kind, mockCards }: { kind: FeatureItem['shot']; mockCards: Card[] }) {
  if (kind === 'list') {
    return (
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 10 }, (_, index) => index).map((index) => (
          <MiniCardImage
            key={index}
            card={mockCards[index % Math.max(mockCards.length, 1)]}
            colorClass={SEVEN_COLOR_BG[index % SEVEN_COLOR_BG.length]}
          />
        ))}
      </div>
    )
  }
  if (kind === 'deck') {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex h-8 items-center gap-2 bg-primary px-2">
          <span className="h-4 w-[12px] rounded-[2px] border border-white bg-secondary" />
          <span className="flex-1 text-xs font-bold text-white">デッキ編成</span>
          <span className="rounded-sm bg-success px-2 py-0.5 text-[10px] font-bold text-white">OK</span>
        </div>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }, (_, index) => index).map((index) => (
            <MiniCardImage
              key={index}
              card={mockCards[index % Math.max(mockCards.length, 1)]}
              colorClass={SEVEN_COLOR_BG[index % SEVEN_COLOR_BG.length]}
            />
          ))}
        </div>
      </div>
    )
  }
  if (kind === 'battle') {
    return (
      <div className="flex min-h-[160px] items-center justify-center gap-6 bg-empty-slot">
        <span
          className="block w-20 -rotate-6 rounded-sm border-2 border-dashed border-empty-slot-border bg-surface"
          style={{ aspectRatio: '63 / 88' }}
        />
        <span className="font-display text-3xl font-extrabold italic text-empty-slot-border">VS</span>
        <span
          className="block w-20 rotate-6 rounded-sm border-2 border-dashed border-empty-slot-border bg-surface"
          style={{ aspectRatio: '63 / 88' }}
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {['カードを見る', 'デッキを組む', '書き出して共有', 'データを守る'].map((label, index) => (
        <div key={label} className="flex items-center gap-3 border-b border-border py-2 last:border-0">
          <span className="w-8 font-display text-lg font-extrabold italic text-secondary">{index + 1}</span>
          <span className="text-sm font-bold text-primary">{label}</span>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* QUICK ACCESS（CONTENTS.md 4-3。docs/design見本には無いが、CONTENTS.md仕様のため実装する） */

function HomeQuickAccess({
  recentDecks,
  cardsById,
  onOpenDeck,
  onCreateDeck,
}: {
  recentDecks: Deck[]
  cardsById: Map<string, Card>
  onOpenDeck: (deckId: string) => void
  onCreateDeck: () => void
}) {
  return (
    <section className="shrink-0 bg-sky-light px-6 py-16 sm:px-12 sm:py-20 lg:px-16">
      <div className="mx-auto max-w-[1280px]">
        <div className="flex items-end gap-4">
          <span className="font-display text-3xl font-extrabold italic text-primary sm:text-5xl">QUICK ACCESS</span>
          <span className="mb-1.5 h-0.5 flex-1 bg-primary" />
        </div>
        <h2 className="mt-2 text-xl font-bold text-text-main sm:text-2xl">最近のデッキ</h2>

        {recentDecks.length === 0 ? (
          <div className="panel mt-8 flex flex-col items-center gap-3 p-10 text-text-muted">
            <p>まだデッキがありません</p>
            <button
              type="button"
              onClick={onCreateDeck}
              className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:brightness-110"
            >
              デッキを作る
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {recentDecks.map((deck) => {
              const channel = deck.channelId ? cardsById.get(deck.channelId) : undefined
              const count = deck.cards.reduce((sum, entry) => sum + entry.count, 0)
              return (
                <RecentDeckTile
                  key={deck.id}
                  deckName={deck.name || '名前未設定のデッキ'}
                  count={count}
                  channel={channel ?? null}
                  onOpen={() => onOpenDeck(deck.id)}
                />
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function RecentDeckTile({
  deckName,
  count,
  channel,
  onOpen,
}: {
  deckName: string
  count: number
  channel: Card | null
  onOpen: () => void
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!channel) {
      setImageUrl(null)
      return
    }
    let cancelled = false
    void getImageUrl(channel.printings[0].image, 'small').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel])

  return (
    <button type="button" onClick={onOpen} className="panel flex items-center gap-3 p-4 text-left hover:brightness-[0.98]">
      <div className="size-16 shrink-0 overflow-hidden rounded-md bg-surface">
        {imageUrl ? (
          <img src={imageUrl} alt={channel?.name ?? ''} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-text-muted">無</div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate font-bold text-text-main">{deckName}</p>
        {channel ? <ClassBadge cardClass={channel.class as CardClass} /> : <span className="text-xs text-text-muted">チャンネル未選択</span>}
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
    <section
      className="relative shrink-0 bg-sky-light px-6 py-20 sm:px-12 sm:py-28 lg:px-16"
      style={{ clipPath: 'polygon(0 48px, 100% 0, 100% 100%, 0 100%)' }}
    >
      <div className="mx-auto max-w-[1280px]">
        <div className="flex items-end gap-4">
          <span className="font-display text-3xl font-extrabold italic text-primary sm:text-5xl">DATA</span>
          <span className="mb-1.5 h-0.5 flex-1 bg-primary" />
        </div>
        <h2 className="mt-2 text-xl font-bold text-text-main sm:text-2xl">データ</h2>

        <div className="mt-8 drop-shadow-[0_6px_16px_rgba(11,43,76,0.1)]">
          <div className="grid grid-cols-1 bg-surface sm:grid-cols-[280px_minmax(0,1fr)]" style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%)' }}>
            <div className="flex flex-col gap-6 bg-primary p-8 text-white">
              <div className="flex flex-col gap-1">
                <span className="font-latin text-xs font-bold tracking-widest text-sky-light">カードデータ版</span>
                <span className="font-display text-4xl font-extrabold italic">{manifestMeta?.version ?? '-'}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-latin text-xs font-bold tracking-widest text-sky-light">収録枚数</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {cards.length}
                  <span className="ml-1 text-sm font-bold text-white">枚</span>
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-latin text-xs font-bold tracking-widest text-sky-light">最終更新</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {manifestMeta ? new Date(manifestMeta.updatedAt).toLocaleDateString('ja-JP') : '-'}
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-8">
              <div className="grid grid-cols-[1fr_auto] gap-4 border-b-2 border-primary pb-2 font-latin text-xs font-bold tracking-widest text-text-muted sm:grid-cols-[120px_minmax(0,1fr)_120px_80px]">
                <span className="hidden sm:inline">商品</span>
                <span>商品名</span>
                <span className="hidden text-right sm:inline">発売日</span>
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
                      className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border py-3 last:border-0 sm:grid-cols-[120px_minmax(0,1fr)_120px_80px]"
                    >
                      <span className="hidden font-latin text-sm font-bold text-primary sm:inline">{product.id}</span>
                      <span className="flex items-center gap-2 text-sm font-bold text-text-main">
                        {product.name}
                        {product.id === latestProductId && (
                          <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-white">最新</span>
                        )}
                      </span>
                      <span className="hidden text-right font-latin text-sm text-text-muted sm:inline">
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

/* ------------------------------------------------------------------ */
/* 下部の呼びかけ（CONTENTS.md 4-5・docs/design見本の.cta） */

function HomeCta({ onCreateDeck, onBrowseCards }: { onCreateDeck: () => void; onBrowseCards: () => void }) {
  return (
    <section
      className="relative -mt-10 shrink-0 overflow-hidden bg-sky-gradient px-6 py-20 text-center sm:px-12 sm:py-24 lg:px-16"
      style={{ clipPath: 'polygon(0 40px, 100% 0, 100% 100%, 0 100%)' }}
    >
      <div
        className="absolute inset-x-[-40%] top-1/3 h-24 -rotate-[10deg] overflow-hidden opacity-60"
        aria-hidden="true"
      >
        <div className="animate-streak h-full w-[220%] bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center gap-6">
        <span className="flex gap-1">
          {SEVEN_COLOR_BORDER.map((borderClass) => (
            <span key={borderClass} className={`block h-2 w-5 -skew-x-[24deg] border-[1.5px] ${borderClass}`} />
          ))}
        </span>
        <h2 className="text-hero-outline text-[1.75rem] font-black leading-tight text-white sm:text-[2.75rem]">
          最初のデッキを組んでみよう
        </h2>
        <p className="text-sm text-white/90">ページの最後まで読んだあなたは、もう始められます</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreateDeck}
            className="flex h-14 items-center gap-3 rounded-full bg-primary px-8 text-base font-bold text-white shadow-[0_10px_24px_rgba(11,43,76,0.35)] hover:brightness-110"
          >
            デッキを作る <span aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            onClick={onBrowseCards}
            className="flex h-14 items-center rounded-full border-2 border-white px-8 text-base font-bold text-white hover:bg-white/15"
          >
            カードを探す
          </button>
        </div>
      </div>
    </section>
  )
}
