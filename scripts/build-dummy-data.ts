// npm run dummy: ダミーカードデータ・ダミー画像を作り、テスト用パスワードで暗号化して
// public/data/ に出力する（docs/仕様_カードデータ.md・docs/仕様_暗号化.md が正）。
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Manifest } from '../src/types/manifest.ts'
import { DUMMY_CARDS, DUMMY_PRODUCTS } from './dummy/cards-data.ts'
import { generateDummyImages } from './dummy/generate-images.ts'
import { drawProductCover } from './dummy/draw-product-cover.ts'
import { deriveKey, encryptKeyCheck, sha256Hex, toBase64 } from './lib/crypto.ts'
import { localDateVersion } from './lib/date.ts'
import { encryptProduct } from './lib/encrypt-product.ts'
import { buildManifest, loadOrCreateSalt } from './lib/manifest.ts'
import { TEST_PASSWORD } from './lib/test-password.ts'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const DATA_DIR = path.join(ROOT, 'public', 'data')
const PRODUCTS_DIR = path.join(DATA_DIR, 'products')
const MANIFEST_PATH = path.join(DATA_DIR, 'manifest.json')

async function main() {
  await mkdir(PRODUCTS_DIR, { recursive: true })

  const salt = loadOrCreateSalt(MANIFEST_PATH)
  const key = await deriveKey(TEST_PASSWORD, salt)

  const images = await generateDummyImages(DUMMY_CARDS)

  const products: Manifest['products'] = []

  for (const product of DUMMY_PRODUCTS) {
    const cards = DUMMY_CARDS.filter((card) => card.products.includes(product.id))
    const cover = await drawProductCover(product.id, product.name, product.releaseDate)
    const { cardsEncrypted, imagesEncrypted } = await encryptProduct(key, product.id, cards, images, cover)

    const cardsFile = `products/${product.id}-cards.enc`
    const imagesFile = `products/${product.id}-images.enc`
    await writeFile(path.join(DATA_DIR, cardsFile), cardsEncrypted)
    await writeFile(path.join(DATA_DIR, imagesFile), imagesEncrypted)

    products.push({
      id: product.id,
      name: product.name,
      releaseDate: product.releaseDate,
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

  console.log(`ダミーデータを書き出しました: ${path.relative(ROOT, MANIFEST_PATH)}`)
  console.log(`  版: ${manifest.version}`)
  console.log(`  salt: ${toBase64(salt)}`)
  console.log(`  弾: ${products.map((p) => `${p.id}(${p.cardCount}枚)`).join(', ')}`)
  console.log(`  テスト用パスワード: ${TEST_PASSWORD}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
