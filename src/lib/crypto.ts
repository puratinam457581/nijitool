// ブラウザ側の暗号化処理（docs/仕様_暗号化.md が正）。Web Crypto API標準の範囲のみを使う。
// scripts/lib/crypto.ts と同じ方式（PBKDF2 600,000回・AES-GCM）。

const PBKDF2_ITERATIONS = 600_000

/** 鍵確認用の固定の平文。docs/仕様_暗号化.md・scripts/lib/crypto.ts と同じ値にすること */
export const KEY_CHECK_PLAINTEXT = 'NIJITOOL-KEY-CHECK'

export function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

/**
 * パスワードとsaltから鍵を作る。
 * 端末に保存するため non-extractable（取り出せない形）にする（CLAUDE.md 6-5）。
 */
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
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
}

/** [IV(12byte)][暗号文] の形のバイナリを復号して文字列に戻す */
export async function decryptText(key: CryptoKey, data: Uint8Array): Promise<string> {
  const iv = data.slice(0, 12)
  const ciphertext = data.slice(12)
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource,
  )
  return new TextDecoder().decode(plaintext)
}

/**
 * 保存済みの鍵が、今のmanifestのkeyCheckに対して使えるかを確かめる。
 * 復号できればtrue、パスワードが変わっている等で復号できなければfalse。
 */
export async function validateKeyCheck(
  key: CryptoKey,
  keyCheck: { iv: string; ciphertext: string },
): Promise<boolean> {
  try {
    const data = new Uint8Array([...fromBase64(keyCheck.iv), ...fromBase64(keyCheck.ciphertext)])
    const plain = await decryptText(key, data)
    return plain === KEY_CHECK_PLAINTEXT
  } catch {
    return false
  }
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
