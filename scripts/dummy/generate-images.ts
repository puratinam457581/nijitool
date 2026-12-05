// カード配列から、全printingの仮画像（小・大）をまとめて作る
import type { Card } from '../../src/types/card.ts'
import type { ImageSet } from '../lib/image-set.ts'
import { drawPrinting } from './draw-card.ts'

export async function generateDummyImages(cards: Card[]): Promise<ImageSet> {
  const result: ImageSet = {}
  for (const card of cards) {
    for (const printing of card.printings) {
      // ダミーデータは必ずレアリティを設定しているので ?? は実質通らない（型上の整合のため）
      result[printing.printingId] = await drawPrinting(card, printing.rarity ?? '')
    }
  }
  return result
}
