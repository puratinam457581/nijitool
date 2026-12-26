// カードデータの読み込み統括処理（docs/仕様_暗号化.md が正）。
// manifest取得 → 保存済み鍵の確認 → 変わった弾だけ再取得・復号・保存、までを担当する。
// Reactに依存しない（テストしやすくするため）。UI側は src/hooks/useCardDataBootstrap.ts を使う。
import { db, type ImageRow, type ProductMetaRow } from './db'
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

interface PreparedProduct {
  meta: ProductMetaRow & { cardIds: string[] }
  cards: Card[] | null
  images: ImageRow[]
}

async function prepareProduct(key: CryptoKey, product: ManifestProduct, previous?: ProductMetaRow): Promise<PreparedProduct> {
  let cards: Card[] | null = null
  if (previous?.cardsHash !== product.cardsHash || previous.cardIds === undefined) {
    const encrypted = await fetchBinary(`${import.meta.env.BASE_URL}data/${product.cardsFile}`)
    if (await sha256Hex(encrypted) !== product.cardsHash) throw new Error('カードデータが更新中です。再読み込みしてください。')
    const json = await decryptText(key, encrypted)
    cards = (JSON.parse(json) as unknown[]).map(normalizeLegacyCard)
  }

  let images: ImageRow[] = []
  if (previous?.imagesHash !== product.imagesHash) {
    const encrypted = await fetchImages(product)
    if (await sha256Hex(encrypted) !== product.imagesHash) throw new Error('画像データが更新中です。再読み込みしてください。')
    const json = await decryptText(key, encrypted)
    const imageMap = JSON.parse(json) as Record<string, { small: string; large: string }>
    images = Object.entries(imageMap).map(([printingId, { small, large }]) => ({
      printingId,
      small: base64ToBlob(small, 'image/webp'),
      large: base64ToBlob(large, 'image/webp'),
    }))
  }

  return {
    meta: {
      id: product.id,
      name: product.name,
      releaseDate: product.releaseDate,
      cardsHash: product.cardsHash,
      imagesHash: product.imagesHash,
      cardIds: cards?.map(card => card.id) ?? previous?.cardIds ?? [],
    },
    cards,
    images,
  }
}

function mergePrintings(cards: Card[]): Card['printings'] {
  return [...new Map(cards.flatMap(card => card.printings).map(printing => [printing.printingId, printing])).values()]
}

/** 商品ごとの配信内容を基準に、端末のカード一覧と画像を揃える。 */
async function saveCatalog(previous: ProductMetaRow[], prepared: PreparedProduct[]) {
  const stored = await db.cards.toArray()
  const cardsById = new Map(stored.map(card => [card.id, card]))
  const productsByCardId = new Map<string, string[]>()
  const updatedCards = new Map<string, Card[]>()
  const unchangedIds = new Set<string>()
  const retainedProducts = new Set(prepared.map(product => product.meta.id))

  for (const product of prepared) {
    for (const id of product.meta.cardIds) {
      const products = productsByCardId.get(id) ?? []
      products.push(product.meta.id)
      productsByCardId.set(id, products)
      if (!product.cards) unchangedIds.add(id)
    }
    for (const card of product.cards ?? []) {
      const variants = updatedCards.get(card.id) ?? []
      variants.push(card)
      updatedCards.set(card.id, variants)
    }
  }

  const nextCards: Card[] = []
  for (const [id, products] of productsByCardId) {
    const old = cardsById.get(id)
    const updates = updatedCards.get(id) ?? []
    const latest = updates.at(-1) ?? old
    if (!latest) continue
    const variants = old && unchangedIds.has(id) ? [old, ...updates] : updates
    nextCards.push({ ...latest, products, printings: variants.length > 0 ? mergePrintings(variants) : latest.printings })
  }

  const updated = nextCards.filter(card => {
    const old = cardsById.get(card.id)
    return !old || updatedCards.has(card.id) || old.products.join(',') !== card.products.join(',')
  })
  const removed = stored.filter(card => !productsByCardId.has(card.id))
  const usedImages = new Set(nextCards.flatMap(card => card.printings.flatMap(printing => [printing.printingId, printing.image])))
  const staleProducts = previous.filter(product => !retainedProducts.has(product.id))
  const staleImageIds = removed.flatMap(card => card.printings.flatMap(printing => [printing.printingId, printing.image]))
  const removedProductOwnedIds = removed
    .filter(card => card.products.every(id => !retainedProducts.has(id)))
    .flatMap(card => card.printings.map(printing => printing.printingId))
  const coverIds = new Set(prepared.map(product => coverImageKey(product.meta.id)))
  const images = prepared.flatMap(product => product.images).filter(row =>
    usedImages.has(row.printingId) || coverIds.has(row.printingId))

  await db.cards.bulkDelete(removed.map(card => card.id))
  await db.cards.bulkPut(updated)
  await db.images.bulkDelete([
    ...staleImageIds.filter(id => !usedImages.has(id)),
    ...staleProducts.map(product => coverImageKey(product.id)),
  ])
  await db.images.bulkPut(images)
  await db.ownedCounts.bulkDelete(removedProductOwnedIds.filter(id => !usedImages.has(id)))
  // 端末の掃除を「0枚にした」とクラウドへ伝えない
  if (removedProductOwnedIds.length > 0) await db.ownedSync.delete('main')
  await db.productMeta.bulkDelete(staleProducts.map(product => product.id))
  await db.productMeta.bulkPut(prepared.map(product => product.meta))
}

/** 取得・検証がすべて完了してから、カタログと版情報を一括で更新する。 */
export async function syncCardData(
  key: CryptoKey,
  manifest: Manifest,
  onProgress?: (progress: LoadProgress) => void,
): Promise<number> {
  const [previousMeta, previousProducts] = await db.transaction('r', db.manifestMeta, db.productMeta, () =>
    Promise.all([db.manifestMeta.get('main'), db.productMeta.toArray()]),
  )
  const previousById = new Map(previousProducts.map(product => [product.id, product]))
  const prepared: PreparedProduct[] = []
  const total = manifest.products.length
  for (const product of manifest.products) {
    const label = `カードデータを準備しています（${product.name}）`
    onProgress?.({ done: prepared.length, total, label })
    prepared.push(await prepareProduct(key, product, previousById.get(product.id)))
    onProgress?.({ done: prepared.length, total, label })
  }

  return db.transaction('rw', [db.cards, db.images, db.ownedCounts, db.ownedSync, db.productMeta, db.manifestMeta], async () => {
    const currentMeta = await db.manifestMeta.get('main')
    const currentProducts = await db.productMeta.toArray()
    if (JSON.stringify(currentMeta) !== JSON.stringify(previousMeta)
      || JSON.stringify(currentProducts) !== JSON.stringify(previousProducts)) {
      const nextVersionAlreadySaved = currentMeta?.updatedAt === manifest.updatedAt
        && currentMeta?.keyCheck.ciphertext === manifest.keyCheck.ciphertext
        && currentProducts.length === total && prepared.every(product => currentProducts.some(saved =>
          saved.id === product.meta.id && saved.cardsHash === product.meta.cardsHash
          && saved.imagesHash === product.meta.imagesHash && saved.cardIds !== undefined))
      if (nextVersionAlreadySaved) return db.cards.count()
      throw new Error('別のタブでカードデータが更新されました。再読み込みしてください。')
    }

    await saveCatalog(previousProducts, prepared)
    await db.manifestMeta.put({
      id: 'main',
      version: manifest.version,
      updatedAt: manifest.updatedAt,
      salt: manifest.salt,
      keyCheck: manifest.keyCheck,
    })
    return db.cards.count()
  })
}

/** sha256のhex文字列を作る（主にテスト・検証用） */
export { sha256Hex }
