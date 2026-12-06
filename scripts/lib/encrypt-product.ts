// 商品(弾)1つ分の「カードJSON」「画像一式」を、それぞれ別ファイルとして暗号化する
// （docs/仕様_暗号化.md: カードJSONと画像を別ファイルにする）
import type { Card } from '../../src/types/card.ts'
import { coverImageKey } from '../../src/lib/imageKeys.ts'
import { encryptText } from './crypto.ts'
import type { ImageSet } from './image-set.ts'

export async function encryptProduct(
  key: CryptoKey,
  productId: string,
  cards: Card[],
  images: ImageSet,
  cover?: { small: Buffer; large: Buffer },
): Promise<{ cardsEncrypted: Uint8Array; imagesEncrypted: Uint8Array }> {
  const cardsEncrypted = await encryptText(key, JSON.stringify(cards))

  const imageMap: Record<string, { small: string; large: string }> = {}
  for (const card of cards) {
    for (const printing of card.printings) {
      const image = images[printing.printingId]
      if (!image) {
        throw new Error(`画像が見つかりません: ${printing.printingId}`)
      }
      imageMap[printing.printingId] = {
        small: image.small.toString('base64'),
        large: image.large.toString('base64'),
      }
    }
  }
  // 商品カバー画像（任意。無ければ商品選択タイルは仮の色ブロックのまま表示される）も
  // カード画像と同じファイル・同じ仕組みで配信する（本物に差し替えても取得漏れが起きないように）
  if (cover) {
    imageMap[coverImageKey(productId)] = {
      small: cover.small.toString('base64'),
      large: cover.large.toString('base64'),
    }
  }
  const imagesEncrypted = await encryptText(key, JSON.stringify(imageMap))

  return { cardsEncrypted, imagesEncrypted }
}
