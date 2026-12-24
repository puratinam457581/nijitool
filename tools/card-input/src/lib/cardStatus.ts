// カード1枚の「入力済み」判定。サーバー側（商品の進み具合）とクライアント側（一覧の絞り込み）の両方で使う
import type { Card, InputStatus } from '../types'

export type CardStatus = 'needsReview' | 'entered' | 'unentered'

/** カードの種類に応じて、入力すべき項目が埋まっているか */
export function isCardEntered(card: Card): boolean {
  if (!card.name.trim() || !card.nameKana.trim()) return false
  if (card.type === 'color') {
    return card.colors.length === 1
      && card.printings.length > 0
      && card.printings.every(printing => Boolean(printing.rarity?.trim()))
  }
  if (card.type !== 'channel' && card.level === undefined) return false
  if (card.type === 'liver' && card.power === undefined) return false
  if (card.type === 'channel' && card.relatedLivers.length === 0) return false
  return card.printings.every((printing) => !!printing.rarity?.trim())
}

/** 要確認が最優先。それ以外は入力済み／未入力の2値 */
export function cardStatus(card: Card, status: InputStatus | undefined): CardStatus {
  if (status?.needsReview) return 'needsReview'
  return isCardEntered(card) ? 'entered' : 'unentered'
}
