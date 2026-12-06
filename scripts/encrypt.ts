// npm run encrypt: private-data/ の元データを、実行時に入力したパスワードで暗号化して
// public/data/ に出力する（docs/仕様_暗号化.md が正）。
// テスト用パスワードでの実行は拒否する（本物データを誤って公開用の値で暗号化しないため）。
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Card } from '../src/types/card.ts'
import type { Manifest } from '../src/types/manifest.ts'
import { deriveKey, encryptKeyCheck, sha256Hex } from './lib/crypto.ts'
import { localDateVersion } from './lib/date.ts'
import { encryptProduct } from './lib/encrypt-product.ts'
import type { ImageSet } from './lib/image-set.ts'
import { buildManifest, loadOrCreateSalt } from './lib/manifest.ts'
import { promptPassword } from './lib/prompt-password.ts'
import { TEST_PASSWORD } from './lib/test-password.ts'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const PRIVATE_DATA_DIR = path.join(ROOT, 'private-data', 'products')
const DATA_DIR = path.join(ROOT, 'public', 'data')
const PRODUCTS_DIR = path.join(DATA_DIR, 'products')
const MANIFEST_PATH = path.join(DATA_DIR, 'manifest.json')

interface ProductMeta {
  name: string
  releaseDate: string
}

interface InputStatus {
  needsReview: boolean
  memo: string
}

async function loadProduct(productId: string) {
  const dir = path.join(PRIVATE_DATA_DIR, productId)
  const meta = JSON.parse(await readFile(path.join(dir, 'product.json'), 'utf-8')) as ProductMeta
  const rawCards = JSON.parse(await readFile(path.join(dir, 'cards.json'), 'utf-8')) as Card[]

  const statusPath = path.join(dir, 'input-status.json')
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
      const small = await readFile(
        path.join(dir, 'images', `${printing.printingId}-small.webp`),
      )
      const large = await readFile(
        path.join(dir, 'images', `${printing.printingId}-large.webp`),
      )
      images[printing.printingId] = { small, large }
    }
  }
  return { meta, cards, images }
}

async function main() {
  if (!existsSync(PRIVATE_DATA_DIR)) {
    console.error(
      `private-data/products/ が見つかりません（${path.relative(ROOT, PRIVATE_DATA_DIR)}）。\n` +
        '元データ（非公開リポジトリ nijinana-data）を private-data/ に用意してから実行してください。',
    )
    process.exitCode = 1
    return
  }

  const password = await promptPassword('パスワードを入力してください: ')

  if (password === TEST_PASSWORD) {
    console.error(
      'テスト用パスワードでは本物のデータを暗号化できません。別のパスワードを使ってください。',
    )
    process.exitCode = 1
    return
  }
  if (password.length === 0) {
    console.error('パスワードが入力されていません。')
    process.exitCode = 1
    return
  }

  const productIds = (await readdir(PRIVATE_DATA_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  if (productIds.length === 0) {
    console.error(`private-data/products/ の中に商品フォルダがありません。`)
    process.exitCode = 1
    return
  }

  await mkdir(PRODUCTS_DIR, { recursive: true })

  const salt = loadOrCreateSalt(MANIFEST_PATH)
  const key = await deriveKey(password, salt)

  const products: Manifest['products'] = []

  for (const productId of productIds) {
    const { meta, cards, images } = await loadProduct(productId)
    const { cardsEncrypted, imagesEncrypted } = await encryptProduct(key, cards, images)

    const cardsFile = `products/${productId}-cards.enc`
    const imagesFile = `products/${productId}-images.enc`
    await writeFile(path.join(DATA_DIR, cardsFile), cardsEncrypted)
    await writeFile(path.join(DATA_DIR, imagesFile), imagesEncrypted)

    products.push({
      id: productId,
      name: meta.name,
      releaseDate: meta.releaseDate,
      cardCount: cards.length,
      cardsFile,
      cardsHash: await sha256Hex(cardsEncrypted),
      imagesFile,
      imagesHash: await sha256Hex(imagesEncrypted),
    })
  }

  const keyCheck = await encryptKeyCheck(key)
  const version = localDateVersion()
  const manifest = buildManifest({ version, salt, keyCheck, products })

  await writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2))

  console.log(`暗号化しました: ${path.relative(ROOT, MANIFEST_PATH)}`)
  console.log(`  版: ${manifest.version}`)
  console.log(`  弾: ${products.map((p) => `${p.id}(${p.cardCount}枚)`).join(', ')}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
