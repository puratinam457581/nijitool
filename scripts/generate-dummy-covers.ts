// 一度だけ実行する補助スクリプト: private-data/products/ の各商品フォルダに、
// 仮の商品カバー画像（cover-small.webp・cover-large.webp）を置く。
// 本物の商品パッケージ画像が用意できたら、同じファイル名で上書きしてから npm run encrypt するだけでよい。
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile, readdir } from 'node:fs/promises'
import { drawProductCover } from './dummy/draw-product-cover.ts'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const PRODUCTS_DIR = path.join(ROOT, 'private-data', 'products')

async function main() {
  const productIds = (await readdir(PRODUCTS_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  for (const productId of productIds) {
    const productDir = path.join(PRODUCTS_DIR, productId)
    const meta = JSON.parse(await readFile(path.join(productDir, 'product.json'), 'utf-8')) as {
      name: string
      releaseDate: string
    }
    const { small, large } = await drawProductCover(productId, meta.name, meta.releaseDate)
    await writeFile(path.join(productDir, 'cover-small.webp'), small)
    await writeFile(path.join(productDir, 'cover-large.webp'), large)
    console.log(`${productId}: cover-small.webp・cover-large.webp を作成しました`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
