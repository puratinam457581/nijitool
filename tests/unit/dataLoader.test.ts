import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  deriveKey as nodeDeriveKey,
  encryptKeyCheck,
  encryptText as nodeEncryptText,
  randomSalt,
  sha256Hex,
  toBase64,
} from '../../scripts/lib/crypto.ts'
import { db } from '../../src/lib/db'
import { deriveAndStoreKey, hasStoredCards, syncCardData, tryUseStoredKey } from '../../src/lib/dataLoader'
import type { Card } from '../../src/types/card'
import type { Manifest } from '../../src/types/manifest'

const PASSWORD = 'correct-password-123'

const sampleCard: Card = {
  id: 'NJ-T01-001',
  name: 'テストカード',
  nameKana: 'てすとかーど',
  type: 'liver',
  classes: ['sol'],
  level: 1,
  power: 1000,
  colors: ['R'],
  triggerColors: [],
  tags: [],
  limited: null,
  irisOne: false,
  keywords: [],
  text: '【登場時】何も起きない。',
  relatedLivers: [],
  products: ['T01'],
  printings: [{ printingId: 'NJ-T01-001-N', rarity: 'C', image: 'NJ-T01-001-N' }],
}

async function buildManifestAndFiles(cards: Card[] = [sampleCard], salt = randomSalt()) {
  const key = await nodeDeriveKey(PASSWORD, salt)
  const cardsEncrypted = await nodeEncryptText(key, JSON.stringify(cards))
  const imageMap = {
    'NJ-T01-001-N': {
      small: Buffer.from('small-image').toString('base64'),
      large: Buffer.from('large-image').toString('base64'),
    },
  }
  const imagesEncrypted = await nodeEncryptText(key, JSON.stringify(imageMap))
  const keyCheck = await encryptKeyCheck(key)

  const manifest: Manifest = {
    version: '2026.01.01',
    updatedAt: new Date().toISOString(),
    salt: toBase64(salt),
    pbkdf2: { iterations: 600_000, hash: 'SHA-256' },
    keyCheck,
    products: [
      {
        id: 'T01',
        name: 'テスト弾',
        releaseDate: '2026-01-01',
        cardCount: cards.length,
        cardsFile: 'products/T01-cards.enc',
        cardsHash: await sha256Hex(cardsEncrypted),
        imagesFile: 'products/T01-images.enc',
        imagesHash: await sha256Hex(imagesEncrypted),
      },
    ],
  }

  const files: Record<string, Uint8Array> = {
    [`/data/${manifest.products[0].cardsFile}`]: cardsEncrypted,
    [`/data/${manifest.products[0].imagesFile}`]: imagesEncrypted,
  }
  return { manifest, files }
}

function stubFetch(files: Record<string, Uint8Array>) {
  const fetchMock = vi.fn(async (url: string) => {
    const data = files[url]
    if (!data) throw new Error(`想定外のURL: ${url}`)
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array(data).buffer,
    } as unknown as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(async () => {
  await db.deviceKey.clear()
  await db.manifestMeta.clear()
  await db.productMeta.clear()
  await db.cards.clear()
  await db.images.clear()
  await db.ownedCounts.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('deriveAndStoreKey / tryUseStoredKey', () => {
  it('正しいパスワードなら鍵を保存し、次回のmanifestでも有効と判定される', async () => {
    const { manifest } = await buildManifestAndFiles()
    const key = await deriveAndStoreKey(PASSWORD, manifest)
    expect(key).not.toBeNull()

    const reused = await tryUseStoredKey(manifest)
    expect(reused).not.toBeNull()
  })

  it('違うパスワードではnullを返し、何も保存しない', async () => {
    const { manifest } = await buildManifestAndFiles()
    const key = await deriveAndStoreKey('wrong-password', manifest)
    expect(key).toBeNull()
    expect(await db.deviceKey.get('main')).toBeUndefined()
  })
})

describe('syncCardData', () => {
  it('カードと画像を復号して端末に保存する', async () => {
    const { manifest, files } = await buildManifestAndFiles()
    stubFetch(files)

    const key = await deriveAndStoreKey(PASSWORD, manifest)
    expect(key).not.toBeNull()
    const cardCount = await syncCardData(key!, manifest)

    expect(cardCount).toBe(1)
    expect(await hasStoredCards()).toBe(true)
    const savedCard = await db.cards.get('NJ-T01-001')
    expect(savedCard?.name).toBe('テストカード')
    const savedImage = await db.images.get('NJ-T01-001-N')
    expect(savedImage?.small).toBeInstanceOf(Blob)
    const savedMeta = await db.productMeta.get('T01')
    expect(savedMeta?.cardsHash).toBe(manifest.products[0].cardsHash)
  })

  it('ハッシュが変わっていない弾は再取得しない', async () => {
    const { manifest, files } = await buildManifestAndFiles()
    const fetchMock = stubFetch(files)

    const key = await deriveAndStoreKey(PASSWORD, manifest)
    await syncCardData(key!, manifest)
    fetchMock.mockClear()

    const cardCount = await syncCardData(key!, manifest)
    expect(cardCount).toBe(1)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('後から処理する商品で画像の取得に失敗しても、既存のカードと版をすべて保持する', async () => {
    const first = await buildManifestAndFiles()
    stubFetch(first.files)
    const key = (await deriveAndStoreKey(PASSWORD, first.manifest))!
    await syncCardData(key, first.manifest)

    const salt = Uint8Array.from(Buffer.from(first.manifest.salt, 'base64'))
    const update = await buildManifestAndFiles([{ ...sampleCard, name: '更新後' }], salt)
    const otherProduct = {
      ...update.manifest.products[0],
      id: 'T02',
      cardsFile: 'products/T02-cards.enc',
      imagesFile: 'products/T02-images.enc',
    }
    update.manifest.products.push(otherProduct)
    update.files['/data/products/T02-cards.enc'] = update.files['/data/products/T01-cards.enc']
    stubFetch(update.files)
    await expect(syncCardData(key, update.manifest)).rejects.toThrow('T02-images.enc')
    expect(await db.cards.get(sampleCard.id)).toMatchObject({ name: sampleCard.name })
    expect(await db.productMeta.get('T01')).toMatchObject({ cardsHash: first.manifest.products[0].cardsHash })
    expect(await db.productMeta.get('T02')).toBeUndefined()
    expect(await db.manifestMeta.get('main')).toMatchObject({ keyCheck: first.manifest.keyCheck })
  })

  it('同じ商品から削除されたカードは旧キャッシュでも一覧から消え、所持枚数は保持する', async () => {
    const first = await buildManifestAndFiles()
    stubFetch(first.files)
    const key = (await deriveAndStoreKey(PASSWORD, first.manifest))!
    await syncCardData(key, first.manifest)
    const oldMeta = (await db.productMeta.get('T01'))!
    delete oldMeta.cardIds
    await db.productMeta.put(oldMeta)
    await db.ownedCounts.put({ printingId: sampleCard.printings[0].printingId, count: 2 })

    const update = await buildManifestAndFiles([], Uint8Array.from(Buffer.from(first.manifest.salt, 'base64')))
    stubFetch(update.files)
    expect(await syncCardData(key, update.manifest)).toBe(0)
    expect(await db.cards.get(sampleCard.id)).toBeUndefined()
    expect(await db.images.get(sampleCard.printings[0].printingId)).toBeUndefined()
    expect(await db.ownedCounts.get(sampleCard.printings[0].printingId)).toMatchObject({ count: 2 })
  })

  it('一方の商品から削除されても、もう一方の商品から引き続き取得できるカードは保持する', async () => {
    const first = await buildManifestAndFiles()
    const product2 = { ...first.manifest.products[0], id: 'T02' }
    first.manifest.products.push(product2)
    stubFetch(first.files)
    const key = (await deriveAndStoreKey(PASSWORD, first.manifest))!
    await syncCardData(key, first.manifest)
    expect(await db.cards.get(sampleCard.id)).toMatchObject({ products: ['T01', 'T02'] })

    const update = await buildManifestAndFiles([], Uint8Array.from(Buffer.from(first.manifest.salt, 'base64')))
    update.manifest.products.push(product2)
    stubFetch(update.files)
    expect(await syncCardData(key, update.manifest)).toBe(1)
    expect(await db.cards.get(sampleCard.id)).toMatchObject({ products: ['T02'] })
    expect(await db.images.get(sampleCard.printings[0].printingId)).toBeDefined()
  })

  it('配信の切り替わりで別の版のカードファイルを取得しても、その内容を保存しない', async () => {
    const first = await buildManifestAndFiles()
    stubFetch(first.files)
    const key = (await deriveAndStoreKey(PASSWORD, first.manifest))!
    await syncCardData(key, first.manifest)

    const update = await buildManifestAndFiles([{ ...sampleCard, name: '更新後' }], Uint8Array.from(Buffer.from(first.manifest.salt, 'base64')))
    stubFetch(first.files)
    await expect(syncCardData(key, update.manifest)).rejects.toThrow('カードデータが更新中')
    expect(await db.cards.get(sampleCard.id)).toMatchObject({ name: sampleCard.name })
    expect(await db.manifestMeta.get('main')).toMatchObject({ keyCheck: first.manifest.keyCheck })
  })

  it('manifestから無くなった弾（ダミーカードなど）は、カード・画像・所持枚数・弾の取得状況を端末から消す', async () => {
    const { manifest, files } = await buildManifestAndFiles()
    stubFetch(files)

    const key = await deriveAndStoreKey(PASSWORD, manifest)
    await syncCardData(key!, manifest)
    await db.ownedCounts.put({ printingId: 'NJ-T01-001-N', count: 2 })
    expect(await db.cards.get('NJ-T01-001')).not.toBeUndefined()

    const manifestWithoutProduct: Manifest = { ...manifest, products: [] }
    const cardCount = await syncCardData(key!, manifestWithoutProduct)

    expect(cardCount).toBe(0)
    expect(await db.cards.get('NJ-T01-001')).toBeUndefined()
    expect(await db.images.get('NJ-T01-001-N')).toBeUndefined()
    expect(await db.ownedCounts.get('NJ-T01-001-N')).toBeUndefined()
    expect(await db.productMeta.get('T01')).toBeUndefined()
  })
})
