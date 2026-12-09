// デッキ欄の並べ替え（CONTENTS.md 5-07 要素06）。
// 押すと今のデッキを一度だけ並べ直す。以後に追加したカードは配列の末尾に入るため、
// そのまま末尾に並ぶ（仕様の「入れた順（C）が標準」の挙動をそのまま活かす）。
import type { Card, CardType } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

// 種類順（A）の並び。チャンネル・カラーカードはメインデッキに入らないが、念のため末尾に用意しておく
const TYPE_ORDER: Record<CardType, number> = { liver: 0, event: 1, stage: 2, channel: 3, color: 4 }

function typeRank(card: Card | undefined): number {
  return card ? TYPE_ORDER[card.type] : Number.MAX_SAFE_INTEGER
}

function levelRank(card: Card | undefined): number {
  return card?.level ?? Number.MAX_SAFE_INTEGER
}

/** A：種類順（liver→event→stage、同じ種類の中はLvの小さい順）。不明なカードは末尾 */
export function sortDeckCardsByType(cards: DeckCardEntry[], cardsById: Map<string, Card>): DeckCardEntry[] {
  return [...cards].sort((a, b) => {
    const cardA = cardsById.get(a.cardId)
    const cardB = cardsById.get(b.cardId)
    const typeDiff = typeRank(cardA) - typeRank(cardB)
    if (typeDiff !== 0) return typeDiff
    const levelDiff = levelRank(cardA) - levelRank(cardB)
    if (levelDiff !== 0) return levelDiff
    return a.cardId.localeCompare(b.cardId)
  })
}

/**
 * B：Lv順（0〜7の昇順）。Lvを持たないカード（イベント／ステージ）はLvありのカードより後ろにまとめ、
 * その中は種類順にする。不明なカードはさらに後ろ
 */
export function sortDeckCardsByLevel(cards: DeckCardEntry[], cardsById: Map<string, Card>): DeckCardEntry[] {
  return [...cards].sort((a, b) => {
    const cardA = cardsById.get(a.cardId)
    const cardB = cardsById.get(b.cardId)
    const levelDiff = levelRank(cardA) - levelRank(cardB)
    if (levelDiff !== 0) return levelDiff
    const typeDiff = typeRank(cardA) - typeRank(cardB)
    if (typeDiff !== 0) return typeDiff
    return a.cardId.localeCompare(b.cardId)
  })
}

/** Lv順（7〜0の降順）。Lvを持たないカードは変わらず後ろにまとめる（不明なカードはさらに後ろ） */
export function sortDeckCardsByLevelDesc(cards: DeckCardEntry[], cardsById: Map<string, Card>): DeckCardEntry[] {
  return [...cards].sort((a, b) => {
    const cardA = cardsById.get(a.cardId)
    const cardB = cardsById.get(b.cardId)
    const aHasLevel = cardA?.level !== undefined
    const bHasLevel = cardB?.level !== undefined
    if (aHasLevel && bHasLevel) {
      const levelDiff = (cardB?.level ?? 0) - (cardA?.level ?? 0)
      if (levelDiff !== 0) return levelDiff
    } else {
      const levelDiff = levelRank(cardA) - levelRank(cardB)
      if (levelDiff !== 0) return levelDiff
    }
    const typeDiff = typeRank(cardA) - typeRank(cardB)
    if (typeDiff !== 0) return typeDiff
    return a.cardId.localeCompare(b.cardId)
  })
}
