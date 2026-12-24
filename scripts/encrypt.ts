// npm run encrypt: private-data/ の元データを、実行時に入力したパスワードで暗号化して
// public/data/ に出力する（docs/仕様_暗号化.md が正）。
// 本体の処理は scripts/lib/encrypt-all.ts（カード入力ツールの「本番に反映」画面と共通）
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { encryptAllProducts } from './lib/encrypt-all.ts'
import { promptPassword } from './lib/prompt-password.ts'
import { decryptText, deriveKey, KEY_CHECK_PLAINTEXT } from './lib/crypto.ts'
import type { Manifest } from '../src/types/manifest.ts'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const PRIVATE_DATA_PRODUCTS_DIR = path.join(ROOT, 'private-data', 'products')
const DATA_DIR = path.join(ROOT, 'public', 'data')

async function main() {
  const password = await promptPassword('パスワードを入力してください: ')

  try {
    if (process.argv.includes('--keep-password')) {
      const manifest: Manifest = JSON.parse(await readFile(path.join(DATA_DIR, 'manifest.json'), 'utf8'))
      const key = await deriveKey(password, Buffer.from(manifest.salt, 'base64'))
      const encrypted = Buffer.concat([Buffer.from(manifest.keyCheck.iv, 'base64'), Buffer.from(manifest.keyCheck.ciphertext, 'base64')])
      const check = await decryptText(key, encrypted).catch(() => undefined)
      if (check !== KEY_CHECK_PLAINTEXT) throw new Error('現在公開中のパスワードと一致しません。ファイルは更新していません。')
    }
    const result = await encryptAllProducts({
      password,
      privateDataProductsDir: PRIVATE_DATA_PRODUCTS_DIR,
      publicDataDir: DATA_DIR,
    })
    console.log(`暗号化しました: ${path.relative(ROOT, path.join(DATA_DIR, 'manifest.json'))}`)
    console.log(`  版: ${result.version}`)
    console.log(`  弾: ${result.products.map((p) => `${p.id}(${p.cardCount}枚)`).join(', ')}`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}

main()
