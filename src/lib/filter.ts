// カード一覧の絞り込み（CONTENTS.md 5-04）
import { CLASS_LABEL, COLOR_LABEL, TYPE_LABEL } from './cardLabels'
import type { ProductMetaRow } from './db'
import type { Card, CardClass, CardType, Color } from '../types/card'

export type TriState = 'any' | 'yes' | 'no'
export type OwnedStatus = 'any' | 'owned' | 'notOwned' | 'lessThanFour'
export type ColorMode = 'any' | 'all'

export interface FilterState {
  types: CardType[]
  classes: CardClass[]
  colors: Color[]
  colorMode: ColorMode
  levelMin: number | null
  levelMax: number | null
  powerMin: number | null
  powerMax: number | null
  tags: string[]
  rarities: string[]
  products: string[]
  limited: TriState
  irisOne: TriState
  keywords: string[]
  ownedStatus: OwnedStatus
  /** お気に入りのイラストを持つカードだけ */
  favoriteOnly: boolean
}

export const DEFAULT_FILTER_STATE: FilterState = {
  types: [],
  classes: [],
  colors: [],
  colorMode: 'any',
  levelMin: null,
  levelMax: null,
  powerMin: null,
  powerMax: null,
  tags: [],
  rarities: [],
  products: [],
  limited: 'any',
  irisOne: 'any',
  keywords: [],
  ownedStatus: 'any',
  favoriteOnly: false,
}

function ownedCountOf(card: Card, ownedCountByPrintingId: Map<string, number>): number {
  return card.printings.reduce((sum, printing) => sum + (ownedCountByPrintingId.get(printing.printingId) ?? 0), 0)
}

export function matchesFilter(
  card: Card,
  filter: FilterState,
  ownedCountByPrintingId: Map<string, number>,
  favoritePrintingIds: ReadonlySet<string> = new Set(),
): boolean {
  if (filter.favoriteOnly && !card.printings.some((printing) => favoritePrintingIds.has(printing.printingId))) return false
  if (filter.types.length > 0 && !filter.types.includes(card.type)) return false
  if (filter.classes.length > 0 && !card.classes.some((c) => filter.classes.includes(c))) return false

  if (filter.colors.length > 0) {
    const matches =
      filter.colorMode === 'all'
        ? filter.colors.every((color) => card.colors.includes(color))
        : filter.colors.some((color) => card.colors.includes(color))
    if (!matches) return false
  }

  if (filter.levelMin !== null && (card.level ?? -Infinity) < filter.levelMin) return false
  if (filter.levelMax !== null && (card.level ?? Infinity) > filter.levelMax) return false
  if (filter.powerMin !== null && (card.power ?? -Infinity) < filter.powerMin) return false
  if (filter.powerMax !== null && (card.power ?? Infinity) > filter.powerMax) return false

  if (filter.tags.length > 0 && !filter.tags.some((tag) => card.tags.includes(tag))) return false
  if (
    filter.rarities.length > 0 &&
    !card.printings.some((printing) => printing.rarity !== undefined && filter.rarities.includes(printing.rarity))
  ) {
    return false
  }
  if (filter.products.length > 0 && !filter.products.some((product) => card.products.includes(product))) return false

  if (filter.limited !== 'any') {
    const hasLimited = card.limited !== null
    if (filter.limited === 'yes' && !hasLimited) return false
    if (filter.limited === 'no' && hasLimited) return false
  }
  if (filter.irisOne !== 'any' && card.irisOne !== (filter.irisOne === 'yes')) return false
  if (filter.keywords.length > 0 && !filter.keywords.some((keyword) => card.keywords.includes(keyword))) return false

  if (filter.ownedStatus !== 'any') {
    const owned = ownedCountOf(card, ownedCountByPrintingId)
    if (filter.ownedStatus === 'owned' && owned <= 0) return false
    if (filter.ownedStatus === 'notOwned' && owned > 0) return false
    if (filter.ownedStatus === 'lessThanFour' && owned >= 4) return false
  }

  return true
}

export function filterCards(
  cards: Card[],
  filter: FilterState,
  ownedCountByPrintingId: Map<string, number>,
  favoritePrintingIds?: ReadonlySet<string>,
): Card[] {
  return cards.filter((card) => matchesFilter(card, filter, ownedCountByPrintingId, favoritePrintingIds))
}

export function countActiveConditions(filter: FilterState): number {
  let count = 0
  if (filter.types.length > 0) count += 1
  if (filter.classes.length > 0) count += 1
  if (filter.colors.length > 0) count += 1
  if (filter.levelMin !== null || filter.levelMax !== null) count += 1
  if (filter.powerMin !== null || filter.powerMax !== null) count += 1
  if (filter.tags.length > 0) count += 1
  if (filter.rarities.length > 0) count += 1
  if (filter.products.length > 0) count += 1
  if (filter.limited !== 'any') count += 1
  if (filter.irisOne !== 'any') count += 1
  if (filter.keywords.length > 0) count += 1
  if (filter.ownedStatus !== 'any') count += 1
  if (filter.favoriteOnly) count += 1
  return count
}

export function hasActiveConditions(filter: FilterState): boolean {
  return countActiveConditions(filter) > 0
}

/** 絞り込みの検索付きピッカー（#タグ・収録商品・キーワード能力）の選択肢1件 */
export interface FilterOption {
  value: string
  label: string
  /** 何枚のカードが当てはまるか（ピッカーの一覧に数字で出す） */
  count: number
}

function sortOptionsByLabel(options: FilterOption[]): FilterOption[] {
  return [...options].sort((a, b) => a.label.localeCompare(b.label, 'ja'))
}

/** #タグの選択肢。並び順はABC順・あいうえお順（カードの多い順ではない。2026-12-07） */
export function tagOptions(cards: Card[]): FilterOption[] {
  const counts = new Map<string, number>()
  for (const card of cards) {
    for (const tag of card.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return sortOptionsByLabel(Array.from(counts, ([tag, count]) => ({ value: tag, label: `#${tag}`, count })))
}

/** キーワード能力の選択肢 */
export function keywordOptions(cards: Card[]): FilterOption[] {
  const counts = new Map<string, number>()
  for (const card of cards) {
    for (const keyword of card.keywords) counts.set(keyword, (counts.get(keyword) ?? 0) + 1)
  }
  return sortOptionsByLabel(Array.from(counts, ([keyword, count]) => ({ value: keyword, label: keyword, count })))
}

/** 収録商品の選択肢 */
export function productOptions(cards: Card[], productNameById: ReadonlyMap<string, Pick<ProductMetaRow, 'name' | 'releaseDate'>>): FilterOption[] {
  const counts = new Map<string, number>()
  for (const card of cards) {
    for (const productId of card.products) counts.set(productId, (counts.get(productId) ?? 0) + 1)
  }
  return sortOptionsByLabel(
    Array.from(counts, ([productId, count]) => ({
      value: productId,
      label: productNameById.get(productId)?.name ?? productId,
      count,
    })),
  )
}

const OWNED_STATUS_LABEL: Record<OwnedStatus, string> = {
  any: '指定なし',
  owned: '持っている',
  notOwned: '持っていない',
  lessThanFour: '4枚未満',
}

const TRI_STATE_LABEL = { yes: 'あり', no: 'なし' } as const

/** 部品05 条件ラベル。1件が1チップ（文言＋そのチップだけ解除する関数） */
export interface FilterChip {
  text: string
  clear: (filter: FilterState) => FilterState
}

export function buildFilterChips(filter: FilterState, productNameById: ReadonlyMap<string, Pick<ProductMetaRow, 'name'>>): FilterChip[] {
  const chips: FilterChip[] = []
  if (filter.favoriteOnly) {
    chips.push({ text: 'お気に入りのみ', clear: (f) => ({ ...f, favoriteOnly: false }) })
  }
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
