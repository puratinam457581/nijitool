// カードデータの読み込み統括処理（docs/仕様_暗号化.md が正）。
// manifest取得 → 保存済み鍵の確認 → 変わった弾だけ再取得・復号・保存、までを担当する。
// Reactに依存しない（テストしやすくするため）。UI側は src/hooks/useCardDataBootstrap.ts を使う。
import { db } from './db'
import { decryptText, deriveKey, fromBase64, sha256Hex, validateKeyCheck } from './crypto'
import { coverImageKey } from './imageKeys'
import type { Manifest, ManifestProduct } from '../types/manifest'
import type { Card } from '../types/card'

export type LoadProgress = { done: number; total: number; label: string }

/** 端末に保存済みのカードが1件でもあるか */
export async function hasStoredCards(): Promise<boolean> {
  return (await db.cards.count()) > 0
}

/** 保存済みの鍵を取得し、今回取得したmanifestに対して有効か確認する */
export async function tryUseStoredKey(manifest: Manifest): Promise<CryptoKey | null> {
  const row = await db.deviceKey.get('main')
  if (!row) return null
  const valid = await validateKeyCheck(row.key, manifest.keyCheck)
  return valid ? row.key : null
}

/**
 * パスワードから鍵を作り、manifestのkeyCheckに対して有効か確認する。
 * 有効なら端末に保存して鍵を返す。無効なら何も保存せずnullを返す（パスワードが違う）。
 */
export async function deriveAndStoreKey(
  password: string,
  manifest: Manifest,
): Promise<CryptoKey | null> {
  const salt = fromBase64(manifest.salt)
  const key = await deriveKey(password, salt)
  const valid = await validateKeyCheck(key, manifest.keyCheck)
  if (!valid) return null
  await db.deviceKey.put({ id: 'main', key, saltB64: manifest.salt })
  return key
}

async function fetchBinary(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) {
    throw new Error(`データの取得に失敗しました (HTTP ${res.status}): ${url}`)
  }
  return new Uint8Array(await res.arrayBuffer())
}

async function fetchImages(product: ManifestProduct) {
  const base = import.meta.env.BASE_URL + 'data/'
  if (!product.imageParts?.length) return fetchBinary(base + product.imagesFile)
  const chunks = await Promise.all(product.imageParts.map(part => fetchBinary(base + part)))
  const bytes = new Uint8Array(chunks.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  if (await sha256Hex(bytes) !== product.imagesHash) throw new Error('分割画像の検証に失敗しました。再読み込みしてください。')
  return bytes
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mimeType })
}

/**
 * 旧スキーマ（`class`を1つだけ持つ）のカードを新スキーマ（`classes`配列）に直す。
 * 2026-12-09の複数クラス対応より前に`npm run encrypt`された暗号化データが端末に残っていても、
 * 再暗号化前にアプリが落ちないようにするための互換シム。再暗号化後は常に`classes`が入っているので、
 * この関数は素通りになる（削除してよい時期が来たら消す）
 */
function normalizeLegacyCard(raw: unknown): Card {
  const card = raw as Card & { class?: Card['classes'][number] }
  if (card.classes === undefined && card.class !== undefined) {
    const { class: legacyClass, ...rest } = card
    return { ...rest, classes: [legacyClass] } as Card
  }
  return card
}

async function syncProduct(
  key: CryptoKey,
  product: ManifestProduct,
  previousHash: { cardsHash?: string; imagesHash?: string } | undefined,
): Promise<number> {
  const needsCards = previousHash?.cardsHash !== product.cardsHash
  const needsImages = previousHash?.imagesHash !== product.imagesHash

  let cards: Card[] | null = null

  if (needsCards) {
    const encrypted = await fetchBinary(`${import.meta.env.BASE_URL}data/${product.cardsFile}`)
    const json = await decryptText(key, encrypted)
    cards = (JSON.parse(json) as unknown[]).map(normalizeLegacyCard)
    await db.cards.bulkPut(cards)
  }

  if (needsImages) {
    if (!cards) {
      // カードは変わっていないが画像だけ変わった場合、printingIdを知るために保存済みカードを使う
      cards = await db.cards.where('products').equals(product.id).toArray()
    }
    const encrypted = await fetchImages(product)
    const json = await decryptText(key, encrypted)
    const imageMap = JSON.parse(json) as Record<string, { small: string; large: string }>
    const rows = Object.entries(imageMap).map(([printingId, { small, large }]) => ({
      printingId,
      small: base64ToBlob(small, 'image/webp'),
      large: base64ToBlob(large, 'image/webp'),
    }))
    await db.images.bulkPut(rows)
  }

  await db.productMeta.put({
    id: product.id,
    name: product.name,
    releaseDate: product.releaseDate,
    cardsHash: product.cardsHash,
    imagesHash: product.imagesHash,
  })

  return product.cardCount
}

/**
 * manifestに無くなった弾（商品）のデータを端末から消す。
 * 商品が1つでも残っているカードは消さず、products欄からその弾のIDだけ外す
 */
async function removeStaleProducts(currentProductIds: Set<string>): Promise<void> {
  const storedMeta = await db.productMeta.toArray()
  const staleIds = storedMeta.map((meta) => meta.id).filter((id) => !currentProductIds.has(id))

  for (const staleId of staleIds) {
    const affectedCards = await db.cards.where('products').equals(staleId).toArray()
    for (const card of affectedCards) {
      const remainingProducts = card.products.filter((id) => currentProductIds.has(id))
      if (remainingProducts.length === 0) {
        const printingIds = card.printings.map((p) => p.printingId)
        await db.images.bulkDelete(printingIds)
        await db.ownedCounts.bulkDelete(printingIds)
        await db.cards.delete(card.id)
      } else {
        await db.cards.put({ ...card, products: remainingProducts })
      }
    }
    await db.images.delete(coverImageKey(staleId))
    await db.productMeta.delete(staleId)
  }
}

/**
 * manifestの内容に合わせて、変わった弾だけ再取得・復号し、端末に保存する。
 * manifestから無くなった弾（ダミーカードなど）は端末からも消す。保存後のカード総数を返す。
 */
export async function syncCardData(
  key: CryptoKey,
  manifest: Manifest,
  onProgress?: (progress: LoadProgress) => void,
): Promise<number> {
  await removeStaleProducts(new Set(manifest.products.map((product) => product.id)))

  const total = manifest.products.length
  let done = 0
  let cardCount = 0

  for (const product of manifest.products) {
    onProgress?.({ done, total, label: `カードデータを準備しています（${product.name}）` })
    const previous = await db.productMeta.get(product.id)
    cardCount += await syncProduct(key, product, previous)
    done += 1
    onProgress?.({ done, total, label: `カードデータを準備しています（${product.name}）` })
  }

  await db.manifestMeta.put({
    id: 'main',
    version: manifest.version,
    updatedAt: manifest.updatedAt,
    salt: manifest.salt,
    keyCheck: manifest.keyCheck,
  })

  return cardCount
}

/** sha256のhex文字列を作る（主にテスト・検証用） */
export { sha256Hex }
