import { describe, expect, it } from 'vitest'
import type { Card } from '../../src/types/card.ts'
import { decryptText, deriveKey, randomSalt } from '../../scripts/lib/crypto.ts'
import { encryptProduct } from '../../scripts/lib/encrypt-product.ts'
import type { ImageSet } from '../../scripts/lib/image-set.ts'

const sampleCard: Card = {
  id: 'NJ-TEST01-001',
  name: 'テストカード',
  nameKana: 'てすとかーど',
  type: 'liver',
  class: 'sol',
  level: 1,
  power: 1000,
  colors: ['R'],
  triggerColors: [],
  tags: [],
  limited: false,
  irisOne: false,
  keywords: [],
  text: '【登場時】何も起きない。',
  relatedLivers: [],
  products: ['TEST01'],
  printings: [{ printingId: 'NJ-TEST01-001-N', rarity: 'C', image: 'NJ-TEST01-001-N' }],
}

const sampleImages: ImageSet = {
  'NJ-TEST01-001-N': { small: Buffer.from('small-image'), large: Buffer.from('large-image') },
}

describe('encryptProduct', () => {
  it('カードJSONと画像を別々に暗号化し、同じ鍵で復号すると元に戻る', async () => {
    const salt = randomSalt()
    const key = await deriveKey('test-password-123', salt)

    const { cardsEncrypted, imagesEncrypted } = await encryptProduct(
      key,
      [sampleCard],
      sampleImages,
    )

    const cardsJson = await decryptText(key, cardsEncrypted)
    expect(JSON.parse(cardsJson)).toEqual([sampleCard])

    const imagesJson = await decryptText(key, imagesEncrypted)
    const images = JSON.parse(imagesJson)
    expect(Buffer.from(images['NJ-TEST01-001-N'].small, 'base64').toString()).toBe('small-image')
    expect(Buffer.from(images['NJ-TEST01-001-N'].large, 'base64').toString()).toBe('large-image')
  })

  it('printingsに対応する画像が無いとエラーになる', async () => {
    const salt = randomSalt()
    const key = await deriveKey('test-password-123', salt)
    await expect(encryptProduct(key, [sampleCard], {})).rejects.toThrow(
      '画像が見つかりません',
    )
  })
})
