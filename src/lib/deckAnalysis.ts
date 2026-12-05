// デッキの分析（CONTENTS.md 5-07 要素10）。Lv分布・色分布と、
// チャンネルのトリガー色のうちデッキに1枚も無い（当てられない）色を求める
import type { Card, Color } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

/** 色の表示順（部品06 色の丸と同じ順） */
export const COLOR_ORDER: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']

const MAX_LEVEL = 7

export interface LevelCount {
  level: number
  count: number
}

export interface ColorCount {
  color: Color
  count: number
}

/** Lv0〜7ごとの枚数（ライバーのみ。Lvを持たないカード・不明なカードは数えない） */
export function levelDistribution(cards: DeckCardEntry[], cardsById: Map<string, Card>): LevelCount[] {
  const counts = new Array<number>(MAX_LEVEL + 1).fill(0)
  for (const entry of cards) {
    const card = cardsById.get(entry.cardId)
    if (card?.level !== undefined) counts[card.level] += entry.count
  }
  return counts.map((count, level) => ({ level, count }))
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

/** チャンネルのトリガー色のうち、デッキにその色のカードが1枚も無いもの（当てられない色） */
export function unreachableTriggerColors(channel: Card | null, colorCounts: ColorCount[]): Color[] {
  if (!channel) return []
  const countByColor = new Map(colorCounts.map((c) => [c.color, c.count]))
  return channel.triggerColors.filter((color) => (countByColor.get(color) ?? 0) === 0)
}
