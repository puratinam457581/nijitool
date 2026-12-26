// デッキの分析（CONTENTS.md 5-07 要素10、7-1 デッキ画像）。Lv分布・種類別枚数・色分布を求める
import type { Card, CardType, Color } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

/** 種類の表示順（デッキ画像・分析で使う。チャンネルはメインデッキに入らないので対象外） */
export const DECK_TYPE_ORDER: CardType[] = ['liver', 'event', 'stage']

/** 色の表示順（部品06 色の丸と同じ順） */
export const COLOR_ORDER: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']

/** グラフに必ず並べるLvの数（Lv0〜10） */
const DEFAULT_LEVEL_COUNT = 11

/** グラフの棒がいっぱいになる枚数（デッキの枚数） */
const CHART_FULL_COUNT = 50

/** 棒の高さの割合（0〜1） */
export function chartRatio(count: number): number {
  return Math.min(1, count / CHART_FULL_COUNT)
}

export interface LevelCount {
  level: number
  count: number
}

export interface ColorCount {
  color: Color
  count: number
}

export interface TypeCount {
  type: CardType
  count: number
}

/** 種類（ライバー／イベント／ステージ）ごとの枚数。不明なカードは数えない */
export function typeDistribution(cards: DeckCardEntry[], cardsById: Map<string, Card>): TypeCount[] {
  const counts: Partial<Record<CardType, number>> = {}
  for (const entry of cards) {
    const card = cardsById.get(entry.cardId)
    if (!card) continue
    counts[card.type] = (counts[card.type] ?? 0) + entry.count
  }
  return DECK_TYPE_ORDER.map((type) => ({ type, count: counts[type] ?? 0 }))
}

/** Lvごとの枚数。Lv11以上はデッキに含まれるものを表示する。 */
export function levelDistribution(cards: DeckCardEntry[], cardsById: Map<string, Card>): LevelCount[] {
  const counts = new Map<number, number>()
  for (let level = 0; level < DEFAULT_LEVEL_COUNT; level++) counts.set(level, 0)
  for (const entry of cards) {
    const level = cardsById.get(entry.cardId)?.level
    if (level !== undefined && Number.isSafeInteger(level) && level >= 0) {
      counts.set(level, (counts.get(level) ?? 0) + entry.count)
    }
  }
  return Array.from(counts, ([level, count]) => ({ level, count })).sort((a, b) => a.level - b.level)
}

/** 色ごとの枚数（カード自身の色にその色を含むカードの枚数。不明なカードは数えない） */
export function colorDistribution(cards: DeckCardEntry[], cardsById: Map<string, Card>): ColorCount[] {
  const counts: Record<Color, number> = { R: 0, O: 0, Y: 0, G: 0, B: 0, I: 0, V: 0 }
  for (const entry of cards) {
    const card = cardsById.get(entry.cardId)
    if (!card) continue
    for (const color of card.colors) counts[color] += entry.count
  }
  return COLOR_ORDER.map((color) => ({ color, count: counts[color] }))
}

export interface MissingCardRow {
  cardId: string
  printingId: string
  /** デッキに入れている枚数 */
  needed: number
  /** 所持枚数（記録が無ければ0） */
  owned: number
  /** 不足している枚数（needed - owned） */
  shortfall: number
}

/** デッキに入っているカードのうち、所持枚数（印刷違いごと）がデッキの必要枚数に満たないもの */
export function missingCards(
  cards: DeckCardEntry[],
  ownedCountByPrintingId: Map<string, number>,
): MissingCardRow[] {
  const rows: MissingCardRow[] = []
  for (const entry of cards) {
    const owned = ownedCountByPrintingId.get(entry.printingId) ?? 0
    if (owned < entry.count) {
      rows.push({ cardId: entry.cardId, printingId: entry.printingId, needed: entry.count, owned, shortfall: entry.count - owned })
    }
  }
  return rows
}

/** デッキ一覧の完成度バーの分母（デッキの枚数） */
export const COMPLETE_DECK_SIZE = 50

/**
 * デッキに入れたカードのうち、手元にある枚数（最大50）。
 * 同じカード番号ならイラスト違いを合算し、番号ごとに「デッキの枚数」と「所持枚数」の少ない方を足す。
 */
export function ownedDeckCount(
  entries: DeckCardEntry[],
  cardsById: Map<string, Card>,
  ownedCountByPrintingId: Map<string, number>,
): number {
  const needed = new Map<string, { count: number; printingIds: Set<string> }>()
  for (const entry of entries) {
    const row = needed.get(entry.cardId) ?? {
      count: 0,
      printingIds: new Set(cardsById.get(entry.cardId)?.printings.map((p) => p.printingId)),
    }
    row.count += entry.count
    row.printingIds.add(entry.printingId)
    needed.set(entry.cardId, row)
  }

  let total = 0
  for (const { count, printingIds } of needed.values()) {
    let owned = 0
    for (const printingId of printingIds) owned += ownedCountByPrintingId.get(printingId) ?? 0
    total += Math.min(count, owned)
  }
  return Math.min(COMPLETE_DECK_SIZE, total)
}

/** デッキ欄の1枚ごとの所持の印。exact＝そのイラストを持っている、other＝別のイラストで持っている */
export type OwnedMark = 'exact' | 'other' | null

/**
 * デッキを1枚ずつ並べた順に、所持している分の印を割り当てる（どちらの印も左から順）。
 * 先に「同じイラスト」の所持分を使い、余った所持枚数（同じカード番号の別イラスト）を残りの枚に割り当てる。
 */
export function ownedMarks(
  copies: { cardId: string; printingId: string }[],
  cardsById: Map<string, Card>,
  ownedCountByPrintingId: Map<string, number>,
): OwnedMark[] {
  const rest = new Map(ownedCountByPrintingId)
  const take = (printingId: string) => {
    const count = rest.get(printingId) ?? 0
    if (count <= 0) return false
    rest.set(printingId, count - 1)
    return true
  }

  const exact: OwnedMark[] = copies.map((copy) => (take(copy.printingId) ? 'exact' : null))
  return exact.map((mark, index) => {
    if (mark) return mark
    const printings = cardsById.get(copies[index].cardId)?.printings ?? []
    return printings.some((printing) => take(printing.printingId)) ? 'other' : null
  })
}
