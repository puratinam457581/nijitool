import { describe, expect, it } from 'vitest'
import { buildDeckText } from '../../src/lib/deckExport'
import type { Card } from '../../src/types/card'
import type { Deck } from '../../src/types/deck'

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

describe('buildDeckText', () => {
  it('1行目にデッキ名、2行目にチャンネル名、その後に枚数とカード名を並べる', () => {
    const channel = makeCard({ id: 'CH', type: 'channel', name: '陽だまりチャンネル' })
    const card = makeCard({ id: 'NJ-DM01-004', name: '歌うたいのメロ' })
    const cardsById = new Map([[channel.id, channel], [card.id, card]])
    const deck = makeDeck({ id: 'D', name: 'メインデッキ', channelId: channel.id, cards: [{ cardId: card.id, printingId: `${card.id}-C`, count: 4 }] })

    expect(buildDeckText(deck, channel, cardsById)).toBe('メインデッキ\n陽だまりチャンネル\n4 歌うたいのメロ（NJ-DM01-004）')
  })

  it('チャンネル未選択・不明なカードも表示する', () => {
    const cardsById = new Map<string, Card>()
    const deck = makeDeck({ id: 'D', cards: [{ cardId: 'GHOST', printingId: 'GHOST-C', count: 2 }] })

    expect(buildDeckText(deck, null, cardsById)).toBe('デッキ\nチャンネル未選択\n2 不明なカード（GHOST）')
  })

  it('デッキに入っている順に関わらず、並び順A（種類順）で出す', () => {
    const stage = makeCard({ id: 'STAGE', type: 'stage', name: 'ステージ', level: undefined })
    const liver = makeCard({ id: 'LIVER', type: 'liver', name: 'リバー', level: 1 })
    const cardsById = new Map([[stage.id, stage], [liver.id, liver]])
    const deck = makeDeck({
      id: 'D',
      cards: [
        { cardId: stage.id, printingId: `${stage.id}-C`, count: 1 },
        { cardId: liver.id, printingId: `${liver.id}-C`, count: 4 },
      ],
    })

    expect(buildDeckText(deck, null, cardsById)).toBe('デッキ\nチャンネル未選択\n4 リバー（LIVER）\n1 ステージ（STAGE）')
  })
})
