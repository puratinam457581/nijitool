// manifest.json の組み立てと、既存ファイルからのsalt再利用（docs/仕様_暗号化.md 5章）
import { existsSync, readFileSync } from 'node:fs'
import type { Manifest } from '../../src/types/manifest.ts'
import { PBKDF2_PARAMS, fromBase64, randomSalt } from './crypto.ts'

/**
 * 既存の manifest.json があればそのsaltを再利用し、無ければ新しく作る。
 * パスワードを変えない限りsaltを固定し、保存済みの鍵が使えなくならないようにするため。
 */
export function loadOrCreateSalt(manifestPath: string): Uint8Array {
  if (existsSync(manifestPath)) {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Manifest
    if (existing.salt) {
      return fromBase64(existing.salt)
    }
  }
  return randomSalt()
}

export function buildManifest(params: {
  version: string
  salt: Uint8Array
  keyCheck: { iv: string; ciphertext: string }
  products: Manifest['products']
}): Manifest {
  return {
    version: params.version,
    updatedAt: new Date().toISOString(),
    salt: Buffer.from(params.salt).toString('base64'),
    pbkdf2: PBKDF2_PARAMS,
    keyCheck: params.keyCheck,
    products: params.products,
  }
}
