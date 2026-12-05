// CONTENTS.md 5-02 カード一覧（一覧画面本体・カード詳細・絞り込み・並べ替え・チャンネル選択）
import { useEffect, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { db, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import { searchCards } from '../lib/search'
import type { Card } from '../types/card'
import { CLASS_LABEL, COLOR_LABEL, TYPE_LABEL } from '../lib/cardLabels'
import { DEFAULT_FILTER_STATE, countActiveConditions, filterCards, type FilterState } from '../lib/filter'
import { DEFAULT_SORT_OPTION, sortCards, sortOptionLabel, type SortOption } from '../lib/sort'
import { CardDetailDialog } from '../components/CardDetailDialog'
import { CardThumbnail } from '../components/CardThumbnail'
import { CardRow, CardRowHeader } from '../components/CardRow'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
import { FilterDialog } from '../components/FilterDialog'
import { Segmented } from '../components/Segmented'
import { SortDialog } from '../components/SortDialog'

const OWNED_STATUS_LABEL: Record<FilterState['ownedStatus'], string> = {
  any: '指定なし',
  owned: '持っている',
  notOwned: '持っていない',
  lessThanFour: '4枚未満',
}

const TRI_STATE_LABEL = { yes: 'あり', no: 'なし' } as const

interface FilterChip {
  text: string
  clear: (filter: FilterState) => FilterState
}

function buildFilterChips(filter: FilterState, productNameById: Map<string, ProductMetaRow>): FilterChip[] {
  const chips: FilterChip[] = []
  if (filter.types.length > 0) {
    chips.push({
      text: `種類: ${filter.types.map((type) => TYPE_LABEL[type]).join('・')}`,
      clear: (f) => ({ ...f, types: DEFAULT_FILTER_STATE.types }),
    })
  }
  if (filter.classes.length > 0) {
    chips.push({
      text: `クラス: ${filter.classes.map((c) => CLASS_LABEL[c]).join('・')}`,
      clear: (f) => ({ ...f, classes: DEFAULT_FILTER_STATE.classes }),
    })
  }
  if (filter.colors.length > 0) {
    const modeLabel = filter.colorMode === 'all' ? 'すべて含む' : 'いずれかを含む'
    chips.push({
      text: `色: ${filter.colors.map((c) => COLOR_LABEL[c]).join('・')}（${modeLabel}）`,
      clear: (f) => ({ ...f, colors: DEFAULT_FILTER_STATE.colors, colorMode: DEFAULT_FILTER_STATE.colorMode }),
    })
  }
  if (filter.triggerColors.length > 0) {
    chips.push({
      text: `トリガー色: ${filter.triggerColors.map((c) => COLOR_LABEL[c]).join('・')}`,
      clear: (f) => ({ ...f, triggerColors: DEFAULT_FILTER_STATE.triggerColors }),
    })
  }
  if (filter.levelMin !== null || filter.levelMax !== null) {
    chips.push({
      text: `Lv: ${filter.levelMin ?? ''}〜${filter.levelMax ?? ''}`,
      clear: (f) => ({ ...f, levelMin: null, levelMax: null }),
    })
  }
  if (filter.powerMin !== null || filter.powerMax !== null) {
    chips.push({
      text: `パワー: ${filter.powerMin ?? ''}〜${filter.powerMax ?? ''}`,
      clear: (f) => ({ ...f, powerMin: null, powerMax: null }),
    })
  }
  if (filter.tags.length > 0) {
    chips.push({
      text: `#タグ: ${filter.tags.join('・')}`,
      clear: (f) => ({ ...f, tags: DEFAULT_FILTER_STATE.tags }),
    })
  }
  if (filter.rarities.length > 0) {
    chips.push({
      text: `レアリティ: ${filter.rarities.join('・')}`,
      clear: (f) => ({ ...f, rarities: DEFAULT_FILTER_STATE.rarities }),
    })
  }
  if (filter.products.length > 0) {
    chips.push({
      text: `収録商品: ${filter.products.map((id) => productNameById.get(id)?.name ?? id).join('・')}`,
      clear: (f) => ({ ...f, products: DEFAULT_FILTER_STATE.products }),
    })
  }
  if (filter.limited !== 'any') {
    chips.push({
      text: `限定: ${TRI_STATE_LABEL[filter.limited]}`,
      clear: (f) => ({ ...f, limited: DEFAULT_FILTER_STATE.limited }),
    })
  }
  if (filter.irisOne !== 'any') {
    chips.push({
      text: `IRIS ONE: ${TRI_STATE_LABEL[filter.irisOne]}`,
      clear: (f) => ({ ...f, irisOne: DEFAULT_FILTER_STATE.irisOne }),
    })
  }
  if (filter.keywords.length > 0) {
    chips.push({
      text: `キーワード能力: ${filter.keywords.join('・')}`,
      clear: (f) => ({ ...f, keywords: DEFAULT_FILTER_STATE.keywords }),
    })
  }
  if (filter.ownedStatus !== 'any') {
    chips.push({
      text: `所持状況: ${OWNED_STATUS_LABEL[filter.ownedStatus]}`,
      clear: (f) => ({ ...f, ownedStatus: DEFAULT_FILTER_STATE.ownedStatus }),
    })
  }
  return chips
}

type DisplayMode = 'grid' | 'text' | 'table'
type ImageSize = 'small' | 'medium' | 'large'

const DISPLAY_MODE_STORAGE_KEY = 'nijitool.cardListDisplayMode'
const IMAGE_SIZE_PX: Record<ImageSize, number> = { small: 112, medium: 152, large: 200 }

const DISPLAY_MODE_LABEL: Record<DisplayMode, string> = {
  grid: 'グリッド',
  text: 'テキスト',
  table: '表',
}

const IMAGE_SIZE_LABEL: Record<ImageSize, string> = {
  small: '小',
  medium: '中',
  large: '大',
}

function loadStoredDisplayMode(): DisplayMode {
  const stored = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY)
  return stored === 'grid' || stored === 'text' || stored === 'table' ? stored : 'grid'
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

export function CardListScreen() {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [keyword, setKeyword] = useState('')
  const [displayMode, setDisplayMode] = useState<DisplayMode>(loadStoredDisplayMode)
  const [imageSize, setImageSize] = useState<ImageSize>('medium')
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [sortOption, setSortOption] = useState<SortOption>(DEFAULT_SORT_OPTION)
  const [isSortDialogOpen, setIsSortDialogOpen] = useState(false)
  const [filterState, setFilterState] = useState<FilterState>(DEFAULT_FILTER_STATE)
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null)
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false)

  useEffect(() => {
    void Promise.all([db.cards.toArray(), db.productMeta.toArray(), db.ownedCounts.toArray()]).then(
      ([cardRows, productRows, ownedRows]) => {
        setCards(cardRows.sort((a, b) => a.id.localeCompare(b.id)))
        setProducts(productRows)
        setOwnedCounts(ownedRows)
      },
    )
  }, [])

  useEffect(() => {
    localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, displayMode)
  }, [displayMode])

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
  const selectedChannel = selectedChannelId ? (cardsById.get(selectedChannelId) ?? null) : null

  const searchedCards = useMemo(() => (cards ? searchCards(cards, keyword) : []), [cards, keyword])
  const conditionFilteredCards = useMemo(
    () => filterCards(searchedCards, filterState, ownedCountByPrintingId),
    [searchedCards, filterState, ownedCountByPrintingId],
  )
  const filteredCards = useMemo(
    () =>
      selectedChannel
        ? conditionFilteredCards.filter((card) => card.class === selectedChannel.class)
        : conditionFilteredCards,
    [conditionFilteredCards, selectedChannel],
  )
  const sortedCards = useMemo(
    () => sortCards(filteredCards, sortOption, ownedCountByPrintingId),
    [filteredCards, sortOption, ownedCountByPrintingId],
  )
  const showProductGroups = sortOption.primary === 'cardNumber'
  const groups = useMemo(
    () => (showProductGroups ? groupByProduct(sortedCards) : [{ productId: '', cards: sortedCards }]),
    [showProductGroups, sortedCards],
  )
  const selectedCard = selectedCardId ? (cardsById.get(selectedCardId) ?? null) : null
  const filterChips = useMemo(() => buildFilterChips(filterState, productNameById), [filterState, productNameById])
  const activeConditionCount = countActiveConditions(filterState)

  function clearAllFilters() {
    setKeyword('')
    setFilterState(DEFAULT_FILTER_STATE)
  }

  if (cards === null) {
    return <p className="p-6 text-text-muted">読み込み中…</p>
  }

  return (
    <div className="flex h-screen flex-col bg-background">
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
          options={(['grid', 'text', 'table'] satisfies DisplayMode[]).map((mode) => ({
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

      {filterChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 sm:px-4">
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
            const product = productNameById.get(group.productId)
            return (
              <section key={group.productId || 'all'} className="py-4">
                {showProductGroups && (
                  <h2 className="mb-3 font-display text-lg font-extrabold italic text-primary">
                    {product ? product.name : group.productId}
                    {product && (
                      <span className="ml-2 text-xs font-sans font-normal not-italic text-text-muted">
                        {product.releaseDate}
                      </span>
                    )}
                  </h2>
                )}

                {displayMode === 'grid' ? (
                  <div
                    className="grid gap-3"
                    style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${IMAGE_SIZE_PX[imageSize]}px, 1fr))` }}
                  >
                    {group.cards.map((card) => (
                      <CardThumbnail
                        key={card.id}
                        card={card}
                        printing={card.printings[0]}
                        ownedCount={ownedCountForCard(card)}
                        onClick={() => setSelectedCardId(card.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-border">
                    {displayMode === 'table' && <CardRowHeader />}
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

      {isFilterDialogOpen && (
        <FilterDialog
          value={filterState}
          allCards={cards}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onApply={(filter) => {
            setFilterState(filter)
            setIsFilterDialogOpen(false)
          }}
          onClose={() => setIsFilterDialogOpen(false)}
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
          onClose={() => setSelectedCardId(null)}
        />
      )}
    </div>
  )
}

