// private-data/products/ の内容を暗号化して public/data/ に書き出す処理の本体。
// npm run encrypt（CLI、scripts/encrypt.ts）と、カード入力ツールの「本番に反映」画面
// （tools/card-input/server/deploy.ts）の両方から呼ばれる。手順は1つにまとめておく。
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Card } from '../../src/types/card.ts'
import type { Manifest } from '../../src/types/manifest.ts'
import { deriveKey, encryptKeyCheck, sha256Hex } from './crypto.ts'
import { localDateVersion } from './date.ts'
import { encryptProduct } from './encrypt-product.ts'
import type { ImageSet } from './image-set.ts'
import { buildManifest, loadOrCreateSalt } from './manifest.ts'
import { TEST_PASSWORD } from './test-password.ts'

interface ProductMeta {
  name: string
  releaseDate: string
}

/** 商品カバー画像（任意。無ければ商品選択タイルは仮の色ブロックのまま表示される） */
async function loadCover(productDir: string): Promise<{ small: Buffer; large: Buffer } | undefined> {
  const smallPath = path.join(productDir, 'cover-small.webp')
  const largePath = path.join(productDir, 'cover-large.webp')
  if (!existsSync(smallPath) || !existsSync(largePath)) return undefined
  return { small: await readFile(smallPath), large: await readFile(largePath) }
}

interface InputStatus {
  needsReview: boolean
  memo: string
}

async function loadProduct(productDir: string, validateCards?: (cards: Card[]) => Promise<void>) {
  const meta = JSON.parse(await readFile(path.join(productDir, 'product.json'), 'utf-8')) as ProductMeta
  const rawCards = JSON.parse(await readFile(path.join(productDir, 'cards.json'), 'utf-8')) as Card[]
  await validateCards?.(rawCards)

  const statusPath = path.join(productDir, 'input-status.json')
  const status = existsSync(statusPath)
    ? (JSON.parse(await readFile(statusPath, 'utf-8')) as Record<string, InputStatus>)
    : {}
  // 「要確認」の印が付いているカードだけ、公開データに check を持たせる（docs/CONTENTS.md 5-03 項目10）
  const cards = rawCards.map((card) => {
    const cardStatus = status[card.id]
    if (!cardStatus?.needsReview) return card
    return { ...card, check: { uncertain: true, memo: cardStatus.memo } }
  })

  const images: ImageSet = {}
  for (const card of cards) {
    for (const printing of card.printings) {
      const small = await readFile(path.join(productDir, 'images', `${printing.printingId}-small.webp`))
      const large = await readFile(path.join(productDir, 'images', `${printing.printingId}-large.webp`))
      images[printing.printingId] = { small, large }
    }
  }
  const cover = await loadCover(productDir)
  return { meta, cards, images, cover }
}

export interface EncryptAllResult {
  version: string
  products: { id: string; name: string; cardCount: number }[]
}

/**
 * private-data/products/ の全商品を暗号化して public/data/ に書き出す。
 * テスト用パスワードと空文字は拒否する（本物データを誤って公開用の値で暗号化しないため）。
 */
export async function encryptAllProducts(params: {
  password: string
  privateDataProductsDir: string
  publicDataDir: string
  validateCards?: (productId: string, cards: Card[]) => Promise<void>
}): Promise<EncryptAllResult> {
  const { password, privateDataProductsDir, publicDataDir, validateCards } = params

  if (password === TEST_PASSWORD) {
    throw new Error('テスト用パスワードでは本物のデータを暗号化できません。別のパスワードを使ってください。')
  }
  if (password.length === 0) {
    throw new Error('パスワードが入力されていません。')
  }
  if (!existsSync(privateDataProductsDir)) {
    throw new Error(
      `private-data/products/ が見つかりません（${privateDataProductsDir}）。元データ（非公開リポジトリ nijinana-data）を private-data/ に用意してから実行してください。`,
    )
  }

  const productIds = (await readdir(privateDataProductsDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  if (productIds.length === 0) {
    throw new Error('private-data/products/ の中に商品フォルダがありません。')
  }

  const productsDir = path.join(publicDataDir, 'products')
  const manifestPath = path.join(publicDataDir, 'manifest.json')
  await mkdir(productsDir, { recursive: true })

  const salt = loadOrCreateSalt(manifestPath)
  const key = await deriveKey(password, salt)

  const manifestProducts: Manifest['products'] = []
  const summary: EncryptAllResult['products'] = []

  for (const productId of productIds) {
    const { meta, cards, images, cover } = await loadProduct(
      path.join(privateDataProductsDir, productId),
      validateCards && ((cards) => validateCards(productId, cards)),
    )
    const { cardsEncrypted, imagesEncrypted } = await encryptProduct(key, productId, cards, images, cover)

    const cardsFile = `products/${productId}-cards.enc`
    const imagesFile = `products/${productId}-images.enc`
    await writeFile(path.join(publicDataDir, cardsFile), cardsEncrypted)
    await writeFile(path.join(publicDataDir, imagesFile), imagesEncrypted)

    manifestProducts.push({
      id: productId,
      name: meta.name,
      releaseDate: meta.releaseDate,
      cardCount: cards.length,
      cardsFile,
      cardsHash: await sha256Hex(cardsEncrypted),
      imagesFile,
      imagesHash: await sha256Hex(imagesEncrypted),
    })
    summary.push({ id: productId, name: meta.name, cardCount: cards.length })
  }

  const keyCheck = await encryptKeyCheck(key)
  const version = localDateVersion()
  const manifest = buildManifest({ version, salt, keyCheck, products: manifestProducts })
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2))

  return { version, products: summary }
}
