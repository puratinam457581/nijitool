import { describe, expect, it } from 'vitest'
import { chartRatio, colorDistribution, levelDistribution, missingCards, ownedDeckCount, ownedMarks, typeDistribution } from '../../src/lib/deckAnalysis'
import type { Card } from '../../src/types/card'
import type { DeckCardEntry } from '../../src/types/deck'

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  const id = overrides.id
  return {
    id,
    name: `カード${id}`,
    nameKana: 'かーど',
    type: 'liver',
    classes: ['sol'],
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
  it('Lv11以上も実際のLvで集計する', () => {
    const card = makeCard({ id: 'LV12', level: 12 })
    expect(levelDistribution([entry(card.id, 3)], new Map([[card.id, card]])).at(-1))
      .toEqual({ level: 12, count: 3 })
  })

  it('Lvごとの枚数を集計する（枚数は合計で数える）', () => {
    const lv1 = makeCard({ id: 'LV1', level: 1 })
    const lv1b = makeCard({ id: 'LV1B', level: 1 })
    const lv7 = makeCard({ id: 'LV7', level: 7 })
    const cardsById = new Map([lv1, lv1b, lv7].map((card) => [card.id, card]))
    const cards = [entry('LV1', 4), entry('LV1B', 2), entry('LV7', 1)]

    const result = levelDistribution(cards, cardsById)

    expect(result).toHaveLength(11)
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

describe('chartRatio', () => {
  it('50枚を満杯とし、超えた分は満杯のままにする', () => {
    expect(chartRatio(0)).toBe(0)
    expect(chartRatio(20)).toBe(0.4)
    expect(chartRatio(60)).toBe(1)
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

describe('ownedDeckCount', () => {
  const card = makeCard({
    id: 'A',
    printings: [
      { printingId: 'A-C', kind: 'normal', rarity: 'C', image: 'a' },
      { printingId: 'A-P', kind: 'parallel', rarity: 'P', image: 'ap' },
    ],
  })
  const cardsById = new Map([['A', card]])

  it('同じ番号のイラスト違いは、所持枚数を合算する', () => {
    const owned = new Map([['A-C', 1], ['A-P', 1]])
    expect(ownedDeckCount([entry('A', 4)], cardsById, owned)).toBe(2)
  })

  it('デッキの枚数より多く持っていても、デッキの枚数までしか数えない', () => {
    expect(ownedDeckCount([entry('A', 2)], cardsById, new Map([['A-C', 9]]))).toBe(2)
  })

  it('デッキ内で同じ番号が2行に分かれていても、所持枚数を二重に数えない', () => {
    const entries = [
      { cardId: 'A', printingId: 'A-C', count: 2 },
      { cardId: 'A', printingId: 'A-P', count: 2 },
    ]
    expect(ownedDeckCount(entries, cardsById, new Map([['A-C', 3]]))).toBe(3)
  })

  it('データにないカードは、デッキで選んだイラストの所持枚数で数える', () => {
    expect(ownedDeckCount([entry('GHOST', 3)], cardsById, new Map([['GHOST-C', 1]]))).toBe(1)
  })

  it('50枚を超えるデッキでも50が上限', () => {
    const entries = Array.from({ length: 13 }, (_, i) => entry(`X${i}`, 4))
    const owned = new Map(entries.map((e) => [e.printingId, 4]))
    expect(ownedDeckCount(entries, new Map(), owned)).toBe(50)
  })
})

describe('ownedMarks', () => {
  const card = {
    id: 'A',
    printings: [{ printingId: 'A-n' }, { printingId: 'A-p' }],
  } as unknown as Card
  const cardsById = new Map([['A', card]])
  const copies = (...ids: string[]) => ids.map((printingId) => ({ cardId: 'A', printingId }))

  it('4枚中2枚持っていれば、左の2枚だけに印が付く', () => {
    expect(ownedMarks(copies('A-n', 'A-n', 'A-n', 'A-n'), cardsById, new Map([['A-n', 2]])))
      .toEqual(['exact', 'exact', null, null])
  })

  it('別のイラストの所持分は other になる', () => {
    expect(ownedMarks(copies('A-n', 'A-n', 'A-n'), cardsById, new Map([['A-n', 1], ['A-p', 1]])))
      .toEqual(['exact', 'other', null])
  })

  it('同じイラストの枚が後ろにあっても、先に exact を割り当てる', () => {
    expect(ownedMarks(copies('A-p', 'A-n'), cardsById, new Map([['A-n', 1]])))
      .toEqual([null, 'exact'])
  })

  it('持っていなければ印はなく、同じ所持枚数を二重に使わない', () => {
    expect(ownedMarks(copies('A-n', 'A-n'), cardsById, new Map())).toEqual([null, null])
  })
})
