// デッキの書き出しテキスト（CONTENTS.md 7-2）。並び順Aで固定（仕様どおり）
import { sortDeckCardsByType } from './deckSort'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'

export function buildDeckText(deck: Deck, channel: Card | null, cardsById: Map<string, Card>): string {
  const lines = [deck.name, channel ? channel.name : 'チャンネル未選択']
  const sortedCards = sortDeckCardsByType(deck.cards, cardsById)
  for (const entry of sortedCards) {
    const card = cardsById.get(entry.cardId)
    const name = card ? card.name : '不明なカード'
    lines.push(`${entry.count} ${name}（${entry.cardId}）`)
  }
  return lines.join('\n')
}
