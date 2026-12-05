import { describe, expect, it } from 'vitest'
import { sortCards, type SortOption } from '../../src/lib/sort'
import type { Card } from '../../src/types/card'

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  const id = overrides.id
  return {
    id,
    name: 'カード',
    nameKana: 'かーど',
    type: 'liver',
    class: 'sol',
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

const noOwned = new Map<string, number>()

describe('sortCards', () => {
  it('カード番号の昇順で並べる', () => {
    const cards = [makeCard({ id: 'NJ-T01-002' }), makeCard({ id: 'NJ-T01-001' })]
    const option: SortOption = { primary: 'cardNumber', direction: 'asc', secondary: 'none' }
    expect(sortCards(cards, option, noOwned).map((c) => c.id)).toEqual(['NJ-T01-001', 'NJ-T01-002'])
  })

  it('降順にすると逆になる', () => {
    const cards = [makeCard({ id: 'NJ-T01-001' }), makeCard({ id: 'NJ-T01-002' })]
    const option: SortOption = { primary: 'cardNumber', direction: 'desc', secondary: 'none' }
    expect(sortCards(cards, option, noOwned).map((c) => c.id)).toEqual(['NJ-T01-002', 'NJ-T01-001'])
  })

  it('Lvが無いカード（イベントなど）は低い扱いになる', () => {
    const cards = [
      makeCard({ id: 'NJ-T01-001', level: 3 }),
      makeCard({ id: 'NJ-T01-002', level: undefined, type: 'event' }),
    ]
    const option: SortOption = { primary: 'level', direction: 'asc', secondary: 'none' }
    expect(sortCards(cards, option, noOwned).map((c) => c.id)).toEqual(['NJ-T01-002', 'NJ-T01-001'])
  })

  it('第1基準が同点のとき第2基準で並べる', () => {
    const cards = [
      makeCard({ id: 'NJ-T01-002', class: 'sol', level: 3 }),
      makeCard({ id: 'NJ-T01-001', class: 'sol', level: 1 }),
    ]
    const option: SortOption = { primary: 'class', direction: 'asc', secondary: 'level' }
    expect(sortCards(cards, option, noOwned).map((c) => c.id)).toEqual(['NJ-T01-001', 'NJ-T01-002'])
  })

  it('所持数で並べる', () => {
    const cards = [makeCard({ id: 'NJ-T01-001' }), makeCard({ id: 'NJ-T01-002' })]
    const owned = new Map([
      ['NJ-T01-001-C', 1],
      ['NJ-T01-002-C', 5],
    ])
    const option: SortOption = { primary: 'ownedCount', direction: 'desc', secondary: 'none' }
    expect(sortCards(cards, option, owned).map((c) => c.id)).toEqual(['NJ-T01-002', 'NJ-T01-001'])
  })

  it('レアリティ未定（画像だけ先に入れた印刷違い）は最後に扱われる', () => {
    const cards = [
      makeCard({ id: 'NJ-T01-001', printings: [{ printingId: 'NJ-T01-001', image: 'NJ-T01-001' }] }),
      makeCard({ id: 'NJ-T01-002', printings: [{ printingId: 'NJ-T01-002-C', rarity: 'C', image: 'NJ-T01-002-C' }] }),
    ]
    const option: SortOption = { primary: 'rarity', direction: 'asc', secondary: 'none' }
    expect(sortCards(cards, option, noOwned).map((c) => c.id)).toEqual(['NJ-T01-002', 'NJ-T01-001'])
  })

  it('元の配列を変更しない', () => {
    const cards = [makeCard({ id: 'NJ-T01-002' }), makeCard({ id: 'NJ-T01-001' })]
    const option: SortOption = { primary: 'cardNumber', direction: 'asc', secondary: 'none' }
    sortCards(cards, option, noOwned)
    expect(cards.map((c) => c.id)).toEqual(['NJ-T01-002', 'NJ-T01-001'])
  })
})
