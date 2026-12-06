import { describe, expect, it } from 'vitest'
import { colorDistribution, levelDistribution, missingCards, typeDistribution, unreachableTriggerColors } from '../../src/lib/deckAnalysis'
import type { Card } from '../../src/types/card'
import type { DeckCardEntry } from '../../src/types/deck'

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  const id = overrides.id
  return {
    id,
    name: `カード${id}`,
    nameKana: 'かーど',
    type: 'liver',
    class: 'sol',
    level: 3,
    power: 5000,
    colors: ['R'],
    triggerColors: [],
    tags: [],
    limited: null,
    irisOne: false,
    keywords: [],
    text: '',
    relatedLivers: [],
    products: ['T01'],
    printings: [{ printingId: `${id}-C`, rarity: 'C', image: `${id}-C` }],
    ...overrides,
  }
}

function entry(cardId: string, count: number): DeckCardEntry {
  return { cardId, printingId: `${cardId}-C`, count }
}

describe('levelDistribution', () => {
  it('Lvごとの枚数を集計する（枚数は合計で数える）', () => {
    const lv1 = makeCard({ id: 'LV1', level: 1 })
    const lv1b = makeCard({ id: 'LV1B', level: 1 })
    const lv7 = makeCard({ id: 'LV7', level: 7 })
    const cardsById = new Map([lv1, lv1b, lv7].map((card) => [card.id, card]))
    const cards = [entry('LV1', 4), entry('LV1B', 2), entry('LV7', 1)]

    const result = levelDistribution(cards, cardsById)

    expect(result).toHaveLength(8)
    expect(result[1]).toEqual({ level: 1, count: 6 })
    expect(result[7]).toEqual({ level: 7, count: 1 })
    expect(result[0]).toEqual({ level: 0, count: 0 })
  })

  it('Lvを持たないカード（イベント・ステージ）・不明なカードは数えない', () => {
    const event = makeCard({ id: 'EVENT', type: 'event', level: undefined })
    const cardsById = new Map([[event.id, event]])
    const cards = [entry('EVENT', 2), entry('GHOST', 3)]

    const result = levelDistribution(cards, cardsById)

    expect(result.reduce((sum, row) => sum + row.count, 0)).toBe(0)
  })
})

describe('colorDistribution', () => {
  it('色ごとの枚数を集計する（複数色のカードは両方に数える）', () => {
    const red = makeCard({ id: 'RED', colors: ['R'] })
    const redGreen = makeCard({ id: 'RG', colors: ['R', 'G'] })
    const cardsById = new Map([red, redGreen].map((card) => [card.id, card]))
    const cards = [entry('RED', 4), entry('RG', 2)]

    const result = colorDistribution(cards, cardsById)

    expect(result.find((c) => c.color === 'R')?.count).toBe(6)
    expect(result.find((c) => c.color === 'G')?.count).toBe(2)
    expect(result.find((c) => c.color === 'B')?.count).toBe(0)
    expect(result.map((c) => c.color)).toEqual(['R', 'O', 'Y', 'G', 'B', 'I', 'V'])
  })

  it('不明なカードは数えない', () => {
    const cardsById = new Map<string, Card>()
    const cards = [entry('GHOST', 5)]

    const result = colorDistribution(cards, cardsById)

    expect(result.every((c) => c.count === 0)).toBe(true)
  })
})

describe('typeDistribution', () => {
  it('種類（ライバー・イベント・ステージ）ごとの枚数を、この順で返す', () => {
    const liver = makeCard({ id: 'LIV', type: 'liver' })
    const event = makeCard({ id: 'EVT', type: 'event', level: undefined })
    const stage = makeCard({ id: 'STG', type: 'stage', level: undefined })
    const cardsById = new Map([liver, event, stage].map((card) => [card.id, card]))
    const cards = [entry('LIV', 3), entry('EVT', 2), entry('STG', 1)]

    const result = typeDistribution(cards, cardsById)

    expect(result).toEqual([
      { type: 'liver', count: 3 },
      { type: 'event', count: 2 },
      { type: 'stage', count: 1 },
    ])
  })

  it('不明なカードは数えない', () => {
    const cardsById = new Map<string, Card>()
    const result = typeDistribution([entry('GHOST', 5)], cardsById)
    expect(result.every((t) => t.count === 0)).toBe(true)
  })
})

describe('unreachableTriggerColors', () => {
  it('チャンネルのトリガー色のうち、デッキに1枚も無い色を返す', () => {
    const channel = makeCard({ id: 'CH', type: 'channel', triggerColors: ['R', 'B'] })
    const colorCounts = [
      { color: 'R' as const, count: 0 },
      { color: 'O' as const, count: 0 },
      { color: 'Y' as const, count: 0 },
      { color: 'G' as const, count: 0 },
      { color: 'B' as const, count: 3 },
      { color: 'I' as const, count: 0 },
      { color: 'V' as const, count: 0 },
    ]

    expect(unreachableTriggerColors(channel, colorCounts)).toEqual(['R'])
  })

  it('チャンネルが無ければ空配列', () => {
    expect(unreachableTriggerColors(null, [])).toEqual([])
  })

  it('チャンネルのトリガー色が無ければ空配列', () => {
    const channel = makeCard({ id: 'CH', type: 'channel', triggerColors: [] })
    expect(unreachableTriggerColors(channel, [])).toEqual([])
  })
})

describe('missingCards', () => {
  it('所持枚数がデッキの必要枚数に満たないカードだけを返す', () => {
    const cards = [entry('A', 4), entry('B', 2), entry('C', 1)]
    const ownedCountByPrintingId = new Map([
      ['A-C', 2],
      ['B-C', 2],
      // 'C-C' は所持枚数の記録が無い（0扱い）
    ])

    const result = missingCards(cards, ownedCountByPrintingId)

    expect(result).toEqual([
      { cardId: 'A', printingId: 'A-C', needed: 4, owned: 2, shortfall: 2 },
      { cardId: 'C', printingId: 'C-C', needed: 1, owned: 0, shortfall: 1 },
    ])
  })

  it('所持枚数が足りていれば空配列', () => {
    const cards = [entry('A', 4)]
    const ownedCountByPrintingId = new Map([['A-C', 4]])
    expect(missingCards(cards, ownedCountByPrintingId)).toEqual([])
  })
})
