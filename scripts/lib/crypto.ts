// 暗号化まわりの共通処理（docs/仕様_暗号化.md が正）。
// Web Crypto API（標準の範囲）のみを使い、追加のライブラリは使わない。

const PBKDF2_ITERATIONS = 600_000
const PBKDF2_HASH = 'SHA-256'
const IV_BYTES = 12
const SALT_BYTES = 16

export const PBKDF2_PARAMS = { iterations: PBKDF2_ITERATIONS, hash: PBKDF2_HASH as const }

/** 鍵確認用の固定の平文。カードデータとは無関係 */
export const KEY_CHECK_PLAINTEXT = 'NIJITOOL-KEY-CHECK'

export function randomSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(SALT_BYTES))
}

function randomIv(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(IV_BYTES))
}

/** パスワードとsaltからAES-GCM鍵を作る（ビルドスクリプト側はextractable: trueでよい） */
export async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: PBKDF2_HASH,
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
}

/**
 * 文字列を暗号化し、[IV(12byte)][暗号文] を連結したバイナリを返す。
 * saltはファイルに含めない（manifest.json側で1つだけ管理するため）。
 */
export async function encryptText(key: CryptoKey, plaintext: string): Promise<Uint8Array> {
  const iv = randomIv()
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plaintext),
  )
  const result = new Uint8Array(iv.length + ciphertext.byteLength)
  result.set(iv, 0)
  result.set(new Uint8Array(ciphertext), iv.length)
  return result
}

/** encryptText の逆。[IV][暗号文] から元の文字列を復元する */
export async function decryptText(key: CryptoKey, data: Uint8Array): Promise<string> {
  const iv = data.slice(0, IV_BYTES)
  const ciphertext = data.slice(IV_BYTES)
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource,
  )
  return new TextDecoder().decode(plaintext)
}

/** manifest.json の keyCheck（iv・ciphertextをbase64で分けて持つ形）を作る */
export async function encryptKeyCheck(
  key: CryptoKey,
): Promise<{ iv: string; ciphertext: string }> {
  const iv = randomIv()
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(KEY_CHECK_PLAINTEXT),
  )
  return {
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  }
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource)
  return Buffer.from(digest).toString('hex')
}

export function toBase64(data: Uint8Array): string {
  return Buffer.from(data).toString('base64')
}

export function fromBase64(data: string): Uint8Array {
  return new Uint8Array(Buffer.from(data, 'base64'))
}
