import { readFile, writeFile, unlink } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist/data')
const manifestPath = resolve(root, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const chunkSize = 20 * 1024 * 1024
for (const product of manifest.products) {
  if (!/^products\/[\w-]+\.enc$/.test(product.imagesFile)) throw new Error('画像ファイル名を確認してください')
  const path = resolve(root, product.imagesFile)
  const bytes = await readFile(path)
  if (bytes.length <= chunkSize) continue
  product.imageParts = []
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const part = bytes.subarray(offset, offset + chunkSize)
    const name = 'products/' + createHash('sha256').update(part).digest('hex') + '.part'
    await writeFile(resolve(root, name), part)
    product.imageParts.push(name)
  }
  // ビルド出力にある分割前の複製だけを配信対象から外す。
  await unlink(path)
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
