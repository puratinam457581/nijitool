// 確率計算・試し引き（docs/実装の順番.md項目12）。デッキの50枚をシャッフルして1枚ずつ引く簡易シミュレーター
import type { DeckCardEntry } from '../types/deck'

export interface DrawableCard {
  cardId: string
  printingId: string
}

/** デッキの中身（カード番号・印刷違い・枚数）を、1枚ずつのカード配列に展開する */
export function expandDeckCards(cards: DeckCardEntry[]): DrawableCard[] {
  const result: DrawableCard[] = []
  for (const entry of cards) {
    for (let i = 0; i < entry.count; i++) {
      result.push({ cardId: entry.cardId, printingId: entry.printingId })
    }
  }
  return result
}

/** Fisher-Yatesでシャッフルする。randomは0以上1未満を返す関数（テスト時に差し替え可能） */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = result[i]
    result[i] = result[j]
    result[j] = tmp
  }
  return result
}
