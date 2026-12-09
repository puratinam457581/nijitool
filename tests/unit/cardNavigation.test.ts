import { describe, expect, it } from 'vitest'
import { getAdjacentCard } from '../../src/lib/cardNavigation'
import type { Card } from '../../src/types/card'

function makeCard(id: string): Card {
  return {
    id,
    name: id,
    nameKana: id,
    type: 'liver',
    classes: ['sol'],
    colors: ['R'],
    triggerColors: [],
    tags: [],
    limited: null,
    irisOne: false,
    keywords: [],
    text: '',
    relatedLivers: [],
    products: ['T01'],
    printings: [{ printingId: `${id}-N`, rarity: 'C', image: `${id}-N` }],
  }
}

describe('getAdjacentCard', () => {
  const cards = [makeCard('A'), makeCard('B'), makeCard('C')]

  it('次のカードを返す', () => {
    expect(getAdjacentCard(cards, 'A', 'next')?.id).toBe('B')
  })

  it('前のカードを返す', () => {
    expect(getAdjacentCard(cards, 'B', 'prev')?.id).toBe('A')
  })

  it('先頭より前はnull', () => {
    expect(getAdjacentCard(cards, 'A', 'prev')).toBeNull()
  })

  it('末尾より後はnull', () => {
    expect(getAdjacentCard(cards, 'C', 'next')).toBeNull()
  })

  it('一覧にないIDはnull', () => {
    expect(getAdjacentCard(cards, 'Z', 'next')).toBeNull()
  })
})
