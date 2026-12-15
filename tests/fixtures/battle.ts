import { colors } from '../../src/lib/battle/definition'
import type { Card } from '../../src/types/card'
import type { Deck } from '../../src/types/deck'

export const product = { id: 'DM91', name: '一人回し確認用ダミー', releaseDate: '2026-12-10' }
export function dummyCard(index: number, type: Card['type'] = 'liver'): Card {
  const id = 'NJ-DM91-' + String(index).padStart(3, '0')
  return {
    id, name: (type === 'channel' ? '練習チャンネル' : '練習ライバー') + index,
    nameKana: 'れんしゅう', type, classes: ['sol'], level: type === 'channel' ? undefined : 0,
    power: type === 'liver' ? 4000 + index * 1000 : undefined, colors: type === 'liver' ? [...colors] : [],
    triggerColors: [], tags: ['練習'], limited: null, irisOne: false, keywords: [], text: '', relatedLivers: ['練習ライバー'],
    products: [product.id], printings: [{ printingId: id, image: id, rarity: type === 'channel' ? 'CH' : 'N' }],
    battle: { version: 1, status: 'none', effects: [] },
  }
}

export function dummyMatch() {
  const cards = [dummyCard(1, 'channel'), dummyCard(2, 'channel'), ...Array.from({ length: 14 }, (_, index) => dummyCard(index + 3))]
  function deck(name: string, channel: Card, cards: Card[]): Deck {
    return {
      id: name, name, channelId: channel.id, memo: '', createdAt: '', updatedAt: '',
      cards: cards.map((card, index) => ({ cardId: card.id, printingId: card.id, count: index < 12 ? 4 : 2 })),
    }
  }
  const decks: [Deck, Deck] = [deck('練習デッキA', cards[0], cards.slice(2, 15)), deck('練習デッキB', cards[1], cards.slice(3, 16))]
  return { cards, decks }
}

