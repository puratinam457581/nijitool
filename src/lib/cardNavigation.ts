// カード詳細の前後移動（CONTENTS.md 5-03 部品03 前後移動）
import type { Card } from '../types/card'

export function getAdjacentCard(cards: Card[], currentId: string, direction: 'prev' | 'next'): Card | null {
  const index = cards.findIndex((card) => card.id === currentId)
  if (index === -1) return null
  const adjacentIndex = direction === 'prev' ? index - 1 : index + 1
  return cards[adjacentIndex] ?? null
}
