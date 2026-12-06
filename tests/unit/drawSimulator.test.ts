import { describe, expect, it } from 'vitest'
import { expandDeckCards, shuffle } from '../../src/lib/drawSimulator'
import type { DeckCardEntry } from '../../src/types/deck'

describe('expandDeckCards', () => {
  it('枚数ぶんのカードに展開する', () => {
    const cards: DeckCardEntry[] = [
      { cardId: 'NJ-DM01-001', printingId: 'NJ-DM01-001', count: 3 },
      { cardId: 'NJ-DM01-002', printingId: 'NJ-DM01-002-S2', count: 1 },
    ]
    const result = expandDeckCards(cards)
    expect(result).toHaveLength(4)
    expect(result.filter((c) => c.cardId === 'NJ-DM01-001')).toHaveLength(3)
    expect(result[3]).toEqual({ cardId: 'NJ-DM01-002', printingId: 'NJ-DM01-002-S2' })
  })

  it('空配列なら空のまま', () => {
    expect(expandDeckCards([])).toEqual([])
  })
})

describe('shuffle', () => {
  it('同じ要素の集合を保ったまま並びを変える', () => {
    const items = Array.from({ length: 50 }, (_, i) => i)
    const random = sequence([0.9, 0.1, 0.5, 0.2, 0.8])
    const result = shuffle(items, random)
    expect(result).toHaveLength(50)
    expect([...result].sort((a, b) => a - b)).toEqual(items)
  })

  it('乱数の値に応じて決まった並びになる（Fisher-Yatesの手順の確認）', () => {
    const items = [1, 2, 3, 4]
    const result = shuffle(items, () => 0)
    expect(result).toEqual([2, 3, 4, 1])
  })

  it('渡した配列自体は書き換えない', () => {
    const items = [1, 2, 3]
    const original = [...items]
    shuffle(items, () => 0.99)
    expect(items).toEqual(original)
  })
})

function sequence(values: number[]): () => number {
  let i = 0
  return () => values[i++ % values.length]
}
