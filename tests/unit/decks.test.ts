import { describe, expect, it } from 'vitest'
import { createDeck, deckCardCount, importDeck, sortDecks, uniqueDeckName } from '../../src/lib/decks'
import type { Deck } from '../../src/types/deck'

function makeDeck(overrides: Partial<Deck> & { id: string }): Deck {
  return {
    id: overrides.id,
    name: 'デッキ',
    memo: '',
    channelId: null,
    cards: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('uniqueDeckName', () => {
  it('重ならなければそのまま', () => {
    expect(uniqueDeckName('無題のデッキ', [])).toBe('無題のデッキ')
  })

  it('重なっていれば（2）を付ける', () => {
    expect(uniqueDeckName('無題のデッキ', ['無題のデッキ'])).toBe('無題のデッキ（2）')
  })

  it('（2）も重なっていれば（3）にする', () => {
    expect(uniqueDeckName('無題のデッキ', ['無題のデッキ', '無題のデッキ（2）'])).toBe('無題のデッキ（3）')
  })
})

describe('deckCardCount', () => {
  it('入れたカードの枚数を合計する', () => {
    const deck = makeDeck({
      id: 'A',
      cards: [
        { cardId: 'NJ-T01-001', printingId: 'NJ-T01-001-C', count: 4 },
        { cardId: 'NJ-T01-002', printingId: 'NJ-T01-002-C', count: 2 },
      ],
    })
    expect(deckCardCount(deck)).toBe(6)
  })

  it('空のデッキは0', () => {
    expect(deckCardCount(makeDeck({ id: 'A' }))).toBe(0)
  })
})

describe('createDeck', () => {
  it('チャンネルの印刷違いを渡すと保存される（チャンネルのイラストを選べる）', async () => {
    const deck = await createDeck('NJ-T01-001', 'テストデッキ', 'NJ-T01-001-S2')
    expect(deck.channelPrintingId).toBe('NJ-T01-001-S2')
  })

  it('印刷違いを渡さなければ null（通常版扱い）', async () => {
    const deck = await createDeck('NJ-T01-001', '別のデッキ')
    expect(deck.channelPrintingId).toBeNull()
  })
})

describe('importDeck', () => {
  it('デッキコードにはチャンネルの印刷違いが無いため、読み込み後は null になる', async () => {
    const deck = await importDeck({ channelId: 'NJ-T01-001', cards: [], name: '読み込んだデッキ' })
    expect(deck.channelPrintingId).toBeNull()
  })
})

describe('sortDecks', () => {
  const decks = [
    makeDeck({ id: 'A', name: 'いろは', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-03T00:00:00.000Z' }),
    makeDeck({ id: 'B', name: 'あいう', createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }),
  ]

  it('更新日順（新しい順）', () => {
    expect(sortDecks(decks, 'updatedAt').map((d) => d.id)).toEqual(['A', 'B'])
  })

  it('作成日順（新しい順）', () => {
    expect(sortDecks(decks, 'createdAt').map((d) => d.id)).toEqual(['B', 'A'])
  })

  it('名前順', () => {
    expect(sortDecks(decks, 'name').map((d) => d.id)).toEqual(['B', 'A'])
  })

  it('元の配列を変更しない', () => {
    sortDecks(decks, 'name')
    expect(decks.map((d) => d.id)).toEqual(['A', 'B'])
  })
})
