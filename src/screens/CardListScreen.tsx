// CONTENTS.md 5-02 カード一覧（一覧画面本体・カード詳細・絞り込み・並べ替え・チャンネル選択）
import { useEffect, useMemo, useRef, useState } from 'react'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { ChevronDown, ChevronLeft, Search, X } from 'lucide-react'
import { CLASS_LABEL } from '../lib/cardLabels'
import { CARD_GRID_IMAGE_WIDTH } from '../lib/cardGrid'
import { preferredPrinting, useFavoritePrintingIds } from '../lib/favorites'
import { db, type ProductMetaRow } from '../lib/db'
import { searchCards } from '../lib/search'
import type { Card, CardClass } from '../types/card'
import { DEFAULT_FILTER_STATE, buildFilterChips, countActiveConditions, filterCards, type FilterState } from '../lib/filter'
import { isCandidate } from '../lib/ruleCheck'
import { DEFAULT_SORT_OPTION, sortCards, sortOptionLabel, type SortOption } from '../lib/sort'
import { useSettings } from '../lib/settingsContext'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { CardThumbnail } from '../components/CardThumbnail'
import { CardRow, CardRowHeader } from '../components/CardRow'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
import { FilterDialog } from '../components/FilterDialog'
import { ProductSelector } from '../components/ProductSelector'
import { Segmented } from '../components/Segmented'
import { SortDialog } from '../components/SortDialog'
import { useOwnedCounts } from '../lib/ownedCounts'
import { isStarterDeck, starterBoxRowId, starterContents } from '../lib/starterDeck'
import { StarterDeckPanel } from '../components/StarterDeckPanel'

type DisplayMode = 'grid' | 'table'
type ImageSize = 'small' | 'medium' | 'large'
/** チャンネルカードは横長・それ以外は縦長で形が違うため、一覧をタブで分けて表示する。カラーカードはクラスを持たないため別タブにする（2026-12-09追加） */
type CardKindTab = 'channel' | 'color' | 'other'

const DISPLAY_MODE_STORAGE_KEY = 'nijitool.cardListDisplayMode'
const FILTER_STATE_STORAGE_KEY = 'nijitool.cardListFilterState'

const DISPLAY_MODE_LABEL: Record<DisplayMode, string> = {
  grid: 'グリッド',
  table: '表',
}

const CARD_KIND_TAB_LABEL: Record<CardKindTab, string> = {
  channel: 'チャンネル',
  color: 'カラー',
  other: 'その他',
}

const IMAGE_SIZE_LABEL: Record<ImageSize, string> = {
  small: '小',
  medium: '中',
  large: '大',
}

function loadStoredDisplayMode(): DisplayMode {
  const stored = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY)
  return stored === 'grid' || stored === 'table' ? stored : 'grid'
}

function loadStoredFilterState(): FilterState {
  const stored = localStorage.getItem(FILTER_STATE_STORAGE_KEY)
  if (!stored) return DEFAULT_FILTER_STATE
  try {
    return { ...DEFAULT_FILTER_STATE, ...(JSON.parse(stored) as Partial<FilterState>) }
  } catch {
    return DEFAULT_FILTER_STATE
  }
}

function groupByProduct(cards: Card[]): { productId: string; cards: Card[] }[] {
  const groups: { productId: string; cards: Card[] }[] = []
  for (const card of cards) {
    const productId = card.id.split('-')[1] ?? ''
    const last = groups[groups.length - 1]
    if (last && last.productId === productId) {
      last.cards.push(card)
    } else {
      groups.push({ productId, cards: [card] })
    }
  }
  return groups
}

const CLASS_ORDER: CardClass[] = ['sol', 'luna', 'comet', 'stella']

/**
 * 商品（弾）を1つ選んでいるとき、その中をクラスごとに区切って見やすくする。
 * 2クラス以上を持つチャンネルカードは、どちらのクラスの区分にも重複して出す
 */
function groupByClass(cards: Card[]): { cardClass: CardClass; cards: Card[] }[] {
  return CLASS_ORDER.map((cardClass) => ({ cardClass, cards: cards.filter((card) => card.classes.includes(cardClass)) })).filter(
    (group) => group.cards.length > 0,
  )
}

interface CardListScreenProps {
  /** 誤りメモ保存時のトースト表示用。省略可 */
  onShowToast?: (message: string) => void
}

export function CardListScreen({ onShowToast }: CardListScreenProps) {
  const { settings } = useSettings()
  const favoritePrintingIds = useFavoritePrintingIds()
  const [cards, setCards] = useState<Card[] | null>(null)
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useOwnedCounts()
  const [keyword, setKeyword] = useState('')
  const [displayMode, setDisplayMode] = useState<DisplayMode>(loadStoredDisplayMode)
  const [imageSize, setImageSize] = useState<ImageSize>('medium')
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)
  // 最初は商品選択画面（参考ツールの「商品を選ぶ」）。商品を選ぶか「すべてのカードを見る」を押すとtrueにする
  const [isBrowsing, setIsBrowsing] = useState(false)
  const [cardKindTab, setCardKindTab] = useState<CardKindTab>('other')
  const [filterState, setFilterState] = useState<FilterState>(DEFAULT_FILTER_STATE)
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  const [sortOption, setSortOption] = useState<SortOption>(DEFAULT_SORT_OPTION)
  const [isSortDialogOpen, setIsSortDialogOpen] = useState(false)
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null)
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false)
  // [スマホ用] 絞り込み・並べ替え等の項目は、画面上部を占領しないよう既定で折りたたむ（「詳細検索」をタップで開閉）。PCでは常に表示するため使わない
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false)
  const hasLoadedPersistedFilterRef = useRef(false)

  useEffect(() => {
    void Promise.all([db.cards.toArray(), db.productMeta.toArray()]).then(
      ([cardRows, productRows]) => {
        setCards(cardRows.sort((a, b) => a.id.localeCompare(b.id)))
        setProducts(productRows)
      },
    )
  }, [])

  useEffect(() => {
    localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, displayMode)
  }, [displayMode])

  useEffect(() => {
    // 設定（DBからの非同期読み込み）が「保存する」になった直後、1回だけ前回の条件を読み込む。
    // 保存用のuseEffect（下）とは依存配列をあえて分け、同じコミットの中で
    // 読み込みと書き込みが両方走って、読み込んだ値を書き込みが上書きしてしまう事故を避ける
    if (settings.persistFilterState && !hasLoadedPersistedFilterRef.current) {
      hasLoadedPersistedFilterRef.current = true
      setFilterState(loadStoredFilterState())
    }
  }, [settings.persistFilterState])

  useEffect(() => {
    if (settings.persistFilterState && hasLoadedPersistedFilterRef.current) {
      localStorage.setItem(FILTER_STATE_STORAGE_KEY, JSON.stringify(filterState))
    }
  }, [filterState])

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

  function ownedCountForCard(card: Card): number {
    return card.printings.reduce((sum, printing) => sum + (ownedCountByPrintingId.get(printing.printingId) ?? 0), 0)
  }

  function handleOwnedCountChange(printingId: string, count: number) {
    setOwnedCounts((previous) => {
      const next = previous.filter((row) => row.printingId !== printingId)
      next.push({ printingId, count })
      return next
    })
  }

  const cardsById = useMemo(() => {
    const map = new Map<string, Card>()
    for (const card of cards ?? []) map.set(card.id, card)
    return map
  }, [cards])

  const channels = useMemo(() => (cards ?? []).filter((card) => card.type === 'channel'), [cards])
  const knownTags = useMemo(() => new Set((cards ?? []).flatMap((card) => card.tags)), [cards])
  const knownLiverNames = useMemo(
    () => new Set((cards ?? []).filter((card) => card.type === 'liver').map((card) => card.name)),
    [cards],
  )
  const selectedChannel = selectedChannelId ? (cardsById.get(selectedChannelId) ?? null) : null

  const searchedCards = useMemo(() => (cards ? searchCards(cards, keyword) : []), [cards, keyword])
  const conditionFilteredCards = useMemo(
    () => filterCards(searchedCards, filterState, ownedCountByPrintingId, favoritePrintingIds),
    [searchedCards, filterState, ownedCountByPrintingId, favoritePrintingIds],
  )
  const cardKindFilteredCards = useMemo(
    () =>
      conditionFilteredCards.filter((card) => {
        if (cardKindTab === 'channel') return card.type === 'channel'
        if (cardKindTab === 'color') return card.type === 'color'
        return card.type !== 'channel' && card.type !== 'color'
      }),
    [conditionFilteredCards, cardKindTab],
  )
  const channelFilteredCards = useMemo(
    () =>
      selectedChannel
        ? cardKindFilteredCards.filter((card) => isCandidate(selectedChannel, card))
        : cardKindFilteredCards,
    [cardKindFilteredCards, selectedChannel],
  )
  const sortedCards = useMemo(
    () =>
      selectedProductId
        ? channelFilteredCards.filter((card) => card.products.includes(selectedProductId))
        : channelFilteredCards,
    [channelFilteredCards, selectedProductId],
  )
  const cardCountByProductId = useMemo(() => {
    const map = new Map<string, number>()
    for (const card of cards ?? []) {
      for (const productId of card.products) map.set(productId, (map.get(productId) ?? 0) + 1)
    }
    return map
  }, [cards])
  const groups = useMemo(() => {
    const rawGroups = selectedProductId
      ? cardKindTab === 'color'
        ? [{ key: 'color', label: 'カラーカード', sublabel: undefined, cards: sortedCards }]
        : groupByClass(sortedCards).map((group) => ({ key: group.cardClass, label: CLASS_LABEL[group.cardClass], sublabel: undefined, cards: group.cards }))
      : groupByProduct(sortedCards).map((group) => ({
          key: group.productId || 'all',
          label: productNameById.get(group.productId)?.name ?? group.productId,
          sublabel: productNameById.get(group.productId)?.releaseDate,
          cards: group.cards,
        }))
    // 並べ替えはグループ分け（商品ごと・クラスごと）自体は保ったまま、各グループの中の順番だけ変える
    return rawGroups.map((group) => ({
      ...group,
      cards: sortCards(group.cards, sortOption, settings.secondarySortCriterion, ownedCountByPrintingId),
    }))
  }, [selectedProductId, cardKindTab, sortedCards, productNameById, sortOption, settings.secondarySortCriterion, ownedCountByPrintingId])
  const selectedCard = selectedCardId ? (cardsById.get(selectedCardId) ?? null) : null
  const filterChips = useMemo(() => buildFilterChips(filterState, productNameById), [filterState, productNameById])
  const activeConditionCount = countActiveConditions(filterState)

  function clearAllFilters() {
    setKeyword('')
    setFilterState(DEFAULT_FILTER_STATE)
  }

  if (cards === null) {
    return <ScreenSkeleton />
  }

  // 商品を選ぶ前（参考ツールの「商品を選ぶ」画面に配置を合わせた入口）。検索・絞り込みはここには出さない
  if (!isBrowsing) {
    return (
      <div className="h-full overflow-y-auto bg-background">
        <ProductSelector
          products={products}
          cardCountByProductId={cardCountByProductId}
          totalCardCount={cards.length}
          onSelectProduct={(productId) => {
            setSelectedProductId(productId)
            setIsBrowsing(true)
          }}
          onViewAll={() => {
            setSelectedProductId(null)
            setIsBrowsing(true)
          }}
        />
      </div>
    )
  }

  const selectedProduct = selectedProductId ? productNameById.get(selectedProductId) : undefined

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={() => setIsBrowsing(false)}
          className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-sm font-bold text-text-muted hover:text-primary"
        >
          <ChevronLeft className="size-4" />
          商品選択に戻る
        </button>
        <span className="text-sm font-bold text-text-main">{selectedProduct ? selectedProduct.name : 'すべてのカード'}</span>
      </div>

      {selectedProductId && isStarterDeck(selectedProductId) && settings.showOwnedCount && (
        <StarterDeckPanel
          productId={selectedProductId}
          productName={selectedProduct?.name ?? selectedProductId}
          contents={starterContents(cards ?? [], selectedProductId)}
          boxes={ownedCountByPrintingId.get(starterBoxRowId(selectedProductId)) ?? 0}
        />
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-surface px-3 py-3 sm:gap-2 sm:px-4">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="名前・効果・タグで検索"
            className="h-11 w-full rounded-md border border-border bg-surface pl-9 pr-9 text-sm text-text-main outline-none focus:border-secondary focus:ring-[3px] focus:ring-secondary/20"
          />
          {keyword && (
            <button
              type="button"
              onClick={() => setKeyword('')}
              aria-label="検索キーワードを消す"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsMobileFiltersOpen((open) => !open)}
          aria-expanded={isMobileFiltersOpen}
          className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary sm:hidden"
        >
          詳細検索{activeConditionCount > 0 ? `（${activeConditionCount}）` : ''}
          <ChevronDown className={`size-4 transition-transform ${isMobileFiltersOpen ? 'rotate-180' : ''}`} />
        </button>

        <div
          className={`${isMobileFiltersOpen ? 'flex' : 'hidden'} w-full flex-wrap items-center gap-1.5 sm:flex sm:w-auto sm:gap-2`}
        >
          <button
            type="button"
            onClick={() => setIsFilterDialogOpen(true)}
            className="shrink-0 whitespace-nowrap rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary"
          >
            絞り込み{activeConditionCount > 0 ? `（${activeConditionCount}）` : ''}
          </button>

          <button
            type="button"
            onClick={() => setIsSortDialogOpen(true)}
            className="shrink-0 whitespace-nowrap rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary"
          >
            並べ替え：{sortOptionLabel(sortOption)}
          </button>

          <Segmented
            value={displayMode}
            options={(['grid', 'table'] satisfies DisplayMode[]).map((mode) => ({
              value: mode,
              label: DISPLAY_MODE_LABEL[mode],
            }))}
            onChange={setDisplayMode}
          />

          {displayMode === 'grid' && (
            <Segmented
              value={imageSize}
              options={(['small', 'medium', 'large'] satisfies ImageSize[]).map((size) => ({
                value: size,
                label: IMAGE_SIZE_LABEL[size],
              }))}
              onChange={setImageSize}
            />
          )}

          <button
            type="button"
            onClick={() => setIsChannelDialogOpen(true)}
            className="shrink-0 whitespace-nowrap rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main hover:border-secondary"
          >
            チャンネル：{selectedChannel ? selectedChannel.name : '指定なし'}
          </button>
        </div>
      </div>

      <div className="border-b border-border bg-surface px-3 py-2 sm:px-4">
        <Segmented
          value={cardKindTab}
          options={(['channel', 'color', 'other'] satisfies CardKindTab[]).map((tab) => ({
            value: tab,
            label: CARD_KIND_TAB_LABEL[tab],
          }))}
          onChange={setCardKindTab}
        />
      </div>

      {filterChips.length > 0 && (
        <div
          className={`${isMobileFiltersOpen ? 'flex' : 'hidden'} flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 sm:flex sm:px-4`}
        >
          {filterChips.map((chip) => (
            <span
              key={chip.text}
              className="inline-flex items-center gap-1 rounded-full bg-background px-3 py-1 text-xs font-bold text-text-main"
            >
              {chip.text}
              <button
                type="button"
                onClick={() => setFilterState((prev) => chip.clear(prev))}
                aria-label={`${chip.text}の条件を解除`}
                className="text-text-muted hover:text-text-main"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => setFilterState(DEFAULT_FILTER_STATE)} className="text-xs font-bold text-secondary hover:underline">
            すべて解除
          </button>
        </div>
      )}

      <div className="flex items-center justify-end px-3 py-2 text-sm text-text-muted sm:px-4">{sortedCards.length}件</div>

      <div className="flex-1 overflow-y-auto px-3 pb-6 sm:px-4">
        {sortedCards.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-text-muted">
            <p>条件に合うカードがありません</p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="rounded-full border border-primary px-5 py-2 text-sm font-bold text-primary transition-transform hover:-translate-y-px"
            >
              条件を解除
            </button>
          </div>
        ) : (
          groups.map((group) => {
            return (
              <section key={group.key} className="py-4">
                <h2 className="mb-3 font-display text-lg font-extrabold italic text-primary">
                  {group.label}
                  {group.sublabel && (
                    <span className="ml-2 text-xs font-sans font-normal not-italic text-text-muted">{group.sublabel}</span>
                  )}
                </h2>

                {displayMode === 'grid' ? (
                  <div
                    className="grid gap-3"
                    style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_GRID_IMAGE_WIDTH[imageSize]}px, 1fr))` }}
                  >
                    {group.cards.map((card) => (
                      <CardThumbnail
                        key={card.id}
                        card={card}
                        printing={filterState.favoriteOnly ? preferredPrinting(card, favoritePrintingIds) : card.printings[0]}
                        ownedCount={ownedCountForCard(card)}
                        onClick={() => setSelectedCardId(card.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-border">
                    <CardRowHeader />
                    {group.cards.map((card) => (
                      <CardRow
                        key={card.id}
                        card={card}
                        ownedCount={ownedCountForCard(card)}
                        onClick={() => setSelectedCardId(card.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )
          })
        )}
      </div>

      {isFilterDialogOpen && (
        <FilterDialog
          showOwnedStatusFilter={settings.showOwnedStatusFilter}
          value={filterState}
          allCards={cards}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onApply={setFilterState}
          onClose={() => setIsFilterDialogOpen(false)}
        />
      )}

      {isSortDialogOpen && (
        <SortDialog
          value={sortOption}
          onApply={(option) => {
            setSortOption(option)
            setIsSortDialogOpen(false)
          }}
          onClose={() => setIsSortDialogOpen(false)}
        />
      )}

      {isChannelDialogOpen && (
        <ChannelSelectDialog
          channels={channels}
          onSelect={(channelId) => {
            setSelectedChannelId(channelId)
            setIsChannelDialogOpen(false)
          }}
          onViewDetail={(cardId) => setSelectedCardId(cardId)}
          onClose={() => setIsChannelDialogOpen(false)}
        />
      )}

      {selectedCard && (
        <CardDetailDialog
          initialPrintingId={filterState.favoriteOnly ? preferredPrinting(selectedCard, favoritePrintingIds).printingId : undefined}
          card={selectedCard}
          orderedCards={sortedCards}
          cardsById={cardsById}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onOwnedCountChange={handleOwnedCountChange}
          onSelectCard={setSelectedCardId}
          onTagClick={(tag) => {
            setKeyword(tag)
            setSelectedCardId(null)
          }}
          knownTags={knownTags}
          onLiverNameClick={(name) => {
            setKeyword(name)
            setSelectedCardId(null)
          }}
          knownLiverNames={knownLiverNames}
          onClose={() => setSelectedCardId(null)}
          onMistakeNoteSaved={onShowToast}
          onChangeNoteSaved={onShowToast}
        />
      )}
    </div>
  )
}

