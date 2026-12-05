// カード一覧の検索処理。CONTENTS.md 部品04（ひらがな／カタカナを区別しない部分一致）
import type { Card } from '../types/card'

/** カタカナをひらがなに変換し、小文字化する（ひらがな/カタカナ・英字の大小を区別しないため） */
export function normalizeForSearch(input: string): string {
  const hiragana = input.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
  return hiragana.toLowerCase()
}

/** 名前・読み・効果テキスト・タグのいずれかにキーワードが部分一致するか */
export function matchesKeyword(card: Card, keyword: string): boolean {
  const trimmed = keyword.trim()
  if (!trimmed) return true
  const needle = normalizeForSearch(trimmed)
  const haystacks = [card.name, card.nameKana, card.text, ...card.tags]
  return haystacks.some((haystack) => normalizeForSearch(haystack).includes(needle))
}

export function searchCards(cards: Card[], keyword: string): Card[] {
  if (!keyword.trim()) return cards
  return cards.filter((card) => matchesKeyword(card, keyword))
}
