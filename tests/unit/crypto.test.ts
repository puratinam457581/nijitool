import { describe, expect, it } from 'vitest'
import {
  KEY_CHECK_PLAINTEXT,
  decryptText,
  deriveKey,
  encryptKeyCheck,
  encryptText,
  fromBase64,
  randomSalt,
  sha256Hex,
  toBase64,
} from '../../scripts/lib/crypto.ts'

describe('crypto', () => {
  it('暗号化したテキストを同じ鍵で復号できる', async () => {
    const salt = randomSalt()
    const key = await deriveKey('test-password-123', salt)
    const encrypted = await encryptText(key, 'こんにちは、にじなな')
    const decrypted = await decryptText(key, encrypted)
    expect(decrypted).toBe('こんにちは、にじなな')
  })

  it('違うパスワードから作った鍵では復号できない', async () => {
    const salt = randomSalt()
    const key = await deriveKey('correct-password', salt)
    const wrongKey = await deriveKey('wrong-password', salt)
    const encrypted = await encryptText(key, 'secret')
    await expect(decryptText(wrongKey, encrypted)).rejects.toThrow()
  })

  it('同じ平文でもIVが毎回変わるので暗号文は一致しない', async () => {
    const salt = randomSalt()
    const key = await deriveKey('test-password-123', salt)
    const a = await encryptText(key, 'same text')
    const b = await encryptText(key, 'same text')
    expect(toBase64(a)).not.toBe(toBase64(b))
  })

  it('keyCheckの暗号文を同じ鍵で復号するとKEY_CHECK_PLAINTEXTに戻る', async () => {
    const salt = randomSalt()
    const key = await deriveKey('test-password-123', salt)
    const keyCheck = await encryptKeyCheck(key)
    const data = new Uint8Array([...fromBase64(keyCheck.iv), ...fromBase64(keyCheck.ciphertext)])
    const plain = await decryptText(key, data)
    expect(plain).toBe(KEY_CHECK_PLAINTEXT)
  })

  it('同じ内容のsha256ハッシュは一致する', async () => {
    const data = new TextEncoder().encode('hello')
    const hash1 = await sha256Hex(data)
    const hash2 = await sha256Hex(data)
    expect(hash1).toBe(hash2)
    expect(hash1).toHaveLength(64)
  })

  it('base64の変換は往復できる', () => {
    const original = randomSalt()
    expect(fromBase64(toBase64(original))).toEqual(original)
  })
})
