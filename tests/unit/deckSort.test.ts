import { describe, expect, it } from 'vitest'
import { sortDeckCardsByLevel, sortDeckCardsByLevelDesc, sortDeckCardsByType } from '../../src/lib/deckSort'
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

function entry(cardId: string): DeckCardEntry {
  return { cardId, printingId: `${cardId}-C`, count: 1 }
}

describe('sortDeckCardsByType', () => {
  it('liver→event→stageの順に並べ、同じ種類の中はLvの小さい順にする', () => {
    const stage = makeCard({ id: 'STAGE', type: 'stage', level: undefined })
    const event = makeCard({ id: 'EVENT', type: 'event', level: undefined })
    const liverHigh = makeCard({ id: 'LIVER-HIGH', type: 'liver', level: 5 })
    const liverLow = makeCard({ id: 'LIVER-LOW', type: 'liver', level: 1 })
    const cardsById = new Map([stage, event, liverHigh, liverLow].map((card) => [card.id, card]))
    const cards = [entry('STAGE'), entry('LIVER-HIGH'), entry('EVENT'), entry('LIVER-LOW')]

    const result = sortDeckCardsByType(cards, cardsById)

    expect(result.map((e) => e.cardId)).toEqual(['LIVER-LOW', 'LIVER-HIGH', 'EVENT', 'STAGE'])
  })

  it('データに無い（不明な）カードは末尾に送る', () => {
    const liver = makeCard({ id: 'LIVER', type: 'liver', level: 2 })
    const cardsById = new Map([[liver.id, liver]])
    const cards = [entry('GHOST'), entry('LIVER')]

    const result = sortDeckCardsByType(cards, cardsById)

    expect(result.map((e) => e.cardId)).toEqual(['LIVER', 'GHOST'])
  })

  it('並べ替えても配列のコピーを返し、元の配列は変えない', () => {
    const liver = makeCard({ id: 'LIVER', type: 'liver' })
    const cardsById = new Map([[liver.id, liver]])
    const original = [entry('LIVER')]

    const result = sortDeckCardsByType(original, cardsById)

    expect(result).not.toBe(original)
  })
})

describe('sortDeckCardsByLevel', () => {
  it('Lvの小さい順に並べ、Lvを持たないカード（イベント・ステージ）は後ろにまとめて種類順にする', () => {
    const lv5 = makeCard({ id: 'LV5', type: 'liver', level: 5 })
    const lv0 = makeCard({ id: 'LV0', type: 'liver', level: 0 })
    const event = makeCard({ id: 'EVENT', type: 'event', level: undefined })
    const stage = makeCard({ id: 'STAGE', type: 'stage', level: undefined })
    const cardsById = new Map([lv5, lv0, event, stage].map((card) => [card.id, card]))
    const cards = [entry('STAGE'), entry('LV5'), entry('EVENT'), entry('LV0')]

    const result = sortDeckCardsByLevel(cards, cardsById)

    expect(result.map((e) => e.cardId)).toEqual(['LV0', 'LV5', 'EVENT', 'STAGE'])
  })

  it('データに無い（不明な）カードは末尾に送る', () => {
    const liver = makeCard({ id: 'LIVER', type: 'liver', level: 4 })
    const cardsById = new Map([[liver.id, liver]])
    const cards = [entry('GHOST'), entry('LIVER')]

    const result = sortDeckCardsByLevel(cards, cardsById)

    expect(result.map((e) => e.cardId)).toEqual(['LIVER', 'GHOST'])
  })
})

describe('sortDeckCardsByLevelDesc', () => {
  it('Lvの大きい順に並べ、Lvを持たないカード（イベント・ステージ）は昇順と同じく後ろにまとめて種類順にする', () => {
    const lv5 = makeCard({ id: 'LV5', type: 'liver', level: 5 })
    const lv0 = makeCard({ id: 'LV0', type: 'liver', level: 0 })
    const event = makeCard({ id: 'EVENT', type: 'event', level: undefined })
    const stage = makeCard({ id: 'STAGE', type: 'stage', level: undefined })
    const cardsById = new Map([lv5, lv0, event, stage].map((card) => [card.id, card]))
    const cards = [entry('STAGE'), entry('LV0'), entry('EVENT'), entry('LV5')]

    const result = sortDeckCardsByLevelDesc(cards, cardsById)

    expect(result.map((e) => e.cardId)).toEqual(['LV5', 'LV0', 'EVENT', 'STAGE'])
  })

  it('データに無い（不明な）カードは末尾に送る', () => {
    const liver = makeCard({ id: 'LIVER', type: 'liver', level: 4 })
    const cardsById = new Map([[liver.id, liver]])
    const cards = [entry('GHOST'), entry('LIVER')]

    const result = sortDeckCardsByLevelDesc(cards, cardsById)

    expect(result.map((e) => e.cardId)).toEqual(['LIVER', 'GHOST'])
  })
})
