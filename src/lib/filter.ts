// カード一覧の絞り込み（CONTENTS.md 5-04）
import type { Card, CardClass, CardType, Color } from '../types/card'

export type TriState = 'any' | 'yes' | 'no'
export type OwnedStatus = 'any' | 'owned' | 'notOwned' | 'lessThanFour'
export type ColorMode = 'any' | 'all'

export interface FilterState {
  types: CardType[]
  classes: CardClass[]
  colors: Color[]
  colorMode: ColorMode
  triggerColors: Color[]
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
}

export const DEFAULT_FILTER_STATE: FilterState = {
  types: [],
  classes: [],
  colors: [],
  colorMode: 'any',
  triggerColors: [],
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
}

function ownedCountOf(card: Card, ownedCountByPrintingId: Map<string, number>): number {
  return card.printings.reduce((sum, printing) => sum + (ownedCountByPrintingId.get(printing.printingId) ?? 0), 0)
}

export function matchesFilter(card: Card, filter: FilterState, ownedCountByPrintingId: Map<string, number>): boolean {
  if (filter.types.length > 0 && !filter.types.includes(card.type)) return false
  if (filter.classes.length > 0 && !filter.classes.includes(card.class)) return false

  if (filter.colors.length > 0) {
    const matches =
      filter.colorMode === 'all'
        ? filter.colors.every((color) => card.colors.includes(color))
        : filter.colors.some((color) => card.colors.includes(color))
    if (!matches) return false
  }

  if (filter.triggerColors.length > 0 && !filter.triggerColors.some((color) => card.triggerColors.includes(color))) {
    return false
  }

  if (filter.levelMin !== null && (card.level ?? -Infinity) < filter.levelMin) return false
  if (filter.levelMax !== null && (card.level ?? Infinity) > filter.levelMax) return false
  if (filter.powerMin !== null && (card.power ?? -Infinity) < filter.powerMin) return false
  if (filter.powerMax !== null && (card.power ?? Infinity) > filter.powerMax) return false

  if (filter.tags.length > 0 && !filter.tags.some((tag) => card.tags.includes(tag))) return false
  if (filter.rarities.length > 0 && !card.printings.some((printing) => filter.rarities.includes(printing.rarity))) {
    return false
  }
  if (filter.products.length > 0 && !filter.products.some((product) => card.products.includes(product))) return false

  if (filter.limited !== 'any' && card.limited !== (filter.limited === 'yes')) return false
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

export function filterCards(cards: Card[], filter: FilterState, ownedCountByPrintingId: Map<string, number>): Card[] {
  return cards.filter((card) => matchesFilter(card, filter, ownedCountByPrintingId))
}

export function countActiveConditions(filter: FilterState): number {
  let count = 0
  if (filter.types.length > 0) count += 1
  if (filter.classes.length > 0) count += 1
  if (filter.colors.length > 0) count += 1
  if (filter.triggerColors.length > 0) count += 1
  if (filter.levelMin !== null || filter.levelMax !== null) count += 1
  if (filter.powerMin !== null || filter.powerMax !== null) count += 1
  if (filter.tags.length > 0) count += 1
  if (filter.rarities.length > 0) count += 1
  if (filter.products.length > 0) count += 1
  if (filter.limited !== 'any') count += 1
  if (filter.irisOne !== 'any') count += 1
  if (filter.keywords.length > 0) count += 1
  if (filter.ownedStatus !== 'any') count += 1
  return count
}

export function hasActiveConditions(filter: FilterState): boolean {
  return countActiveConditions(filter) > 0
}
