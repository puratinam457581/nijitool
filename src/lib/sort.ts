// カード一覧・候補の並べ替え（CONTENTS.md 5-05）
import type { Card, CardClass, Color } from '../types/card'

export type SortCriterion = 'cardNumber' | 'level' | 'power' | 'name' | 'color' | 'class' | 'rarity' | 'ownedCount'
export type SortDirection = 'asc' | 'desc'

export interface SortOption {
  primary: SortCriterion
  direction: SortDirection
}

export const DEFAULT_SORT_OPTION: SortOption = { primary: 'cardNumber', direction: 'asc' }

/** 並べ替えの第2基準（第1基準が同点のときに使う）。設定画面で選べる（2026-12-07） */
export type SecondarySortCriterion = SortCriterion | 'none'

export const SORT_CRITERION_LABEL: Record<SortCriterion, string> = {
  cardNumber: 'カード番号',
  level: 'Lv',
  power: 'パワー',
  name: '名前',
  color: '色',
  class: 'クラス',
  rarity: 'レアリティ',
  ownedCount: '所持数',
}

const COLOR_ORDER: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']
const CLASS_ORDER: CardClass[] = ['sol', 'luna', 'comet', 'stella']

// 公式のレアリティ順が仕様書にまだ無いため、ダミーデータで使われている並びを仮に採用する。
// 一覧にない文字列は末尾にアルファベット順で並べる。特別イラスト版の★は同じ階級のすぐ後ろに置く。
const RARITY_ORDER = ['C', 'U', 'R', 'SR', 'UR']

function rarityRank(rarity: string | undefined): number {
  if (rarity === undefined) return RARITY_ORDER.length + 2
  const base = rarity.replace(/★+$/, '')
  const index = RARITY_ORDER.indexOf(base)
  const starOffset = rarity.includes('★') ? 0.5 : 0
  return index === -1 ? RARITY_ORDER.length + 1 : index + starOffset
}

function ownedCountOf(card: Card, ownedCountByPrintingId: Map<string, number>): number {
  return card.printings.reduce((sum, printing) => sum + (ownedCountByPrintingId.get(printing.printingId) ?? 0), 0)
}

function compareBy(
  criterion: SortCriterion,
  a: Card,
  b: Card,
  ownedCountByPrintingId: Map<string, number>,
): number {
  switch (criterion) {
    case 'cardNumber':
      return a.id.localeCompare(b.id)
    case 'level':
      return (a.level ?? -1) - (b.level ?? -1)
    case 'power':
      return (a.power ?? -1) - (b.power ?? -1)
    case 'name':
      return a.nameKana.localeCompare(b.nameKana, 'ja')
    case 'color':
      return COLOR_ORDER.indexOf(a.colors[0]) - COLOR_ORDER.indexOf(b.colors[0])
    case 'class':
      return CLASS_ORDER.indexOf(a.classes[0]) - CLASS_ORDER.indexOf(b.classes[0])
    case 'rarity':
      return rarityRank(a.printings[0].rarity) - rarityRank(b.printings[0].rarity)
    case 'ownedCount':
      return ownedCountOf(a, ownedCountByPrintingId) - ownedCountOf(b, ownedCountByPrintingId)
  }
}

export function sortCards(
  cards: Card[],
  option: SortOption,
  secondary: SecondarySortCriterion,
  ownedCountByPrintingId: Map<string, number>,
): Card[] {
  const sign = option.direction === 'asc' ? 1 : -1
  return [...cards].sort((a, b) => {
    const primaryDiff = compareBy(option.primary, a, b, ownedCountByPrintingId) * sign
    if (primaryDiff !== 0) return primaryDiff
    if (secondary === 'none') return 0
    return compareBy(secondary, a, b, ownedCountByPrintingId) * sign
  })
}

export function sortOptionLabel(option: SortOption): string {
  const directionLabel = option.direction === 'asc' ? '昇順' : '降順'
  return `${SORT_CRITERION_LABEL[option.primary]}（${directionLabel}）`
}
