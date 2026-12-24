import type { CardType } from '../types'

export function cardNumberExample(type: CardType): string {
  return type === 'color' ? 'NJ-BP01-C01' : 'NJ-BP01-045'
}

export function validateCardNumber(cardId: string, productCode: string, type: CardType): string | null {
  const match = /^NJ-([A-Za-z0-9]+)-(\d{3}|C\d{2})$/.exec(cardId)
  if (!match || (match[2].startsWith('C') && type !== 'color')) {
    return `カード番号の形式が正しくありません（例: ${cardNumberExample(type)}）`
  }
  if (productCode && match[1] !== productCode) {
    return '商品コードとカード番号が食い違っています'
  }
  return null
}
