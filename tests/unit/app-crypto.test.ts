import { describe, expect, it } from 'vitest'
import {
  deriveKey as nodeDeriveKey,
  encryptKeyCheck,
  encryptText as nodeEncryptText,
  randomSalt,
  sha256Hex as nodeSha256Hex,
} from '../../scripts/lib/crypto.ts'
import {
  decryptText,
  deriveKey,
  fromBase64,
  sha256Hex,
  toBase64,
  validateKeyCheck,
} from '../../src/lib/crypto'

describe('src/lib/crypto（ブラウザ側）と scripts/lib/crypto（ビルド側）の互換性', () => {
  it('ビルド側で暗号化した文字列を、ブラウザ側の処理で復号できる', async () => {
    const salt = randomSalt()
    const nodeKey = await nodeDeriveKey('shared-password', salt)
    const encrypted = await nodeEncryptText(nodeKey, 'こんにちは、にじなな')

    const browserKey = await deriveKey('shared-password', salt)
    const plain = await decryptText(browserKey, encrypted)
    expect(plain).toBe('こんにちは、にじなな')
  })

  it('keyCheckをブラウザ側のvalidateKeyCheckで検証できる', async () => {
    const salt = randomSalt()
    const nodeKey = await nodeDeriveKey('shared-password', salt)
    const keyCheck = await encryptKeyCheck(nodeKey)

    const correctKey = await deriveKey('shared-password', salt)
    expect(await validateKeyCheck(correctKey, keyCheck)).toBe(true)

    const wrongKey = await deriveKey('wrong-password', salt)
    expect(await validateKeyCheck(wrongKey, keyCheck)).toBe(false)
  })

  it('base64の変換は往復できる', () => {
    const bytes = new Uint8Array([1, 2, 3, 250, 251, 0])
    expect(fromBase64(toBase64(bytes))).toEqual(bytes)
  })

  it('sha256Hexはビルド側と同じ値になる', async () => {
    const data = new TextEncoder().encode('hello')
    expect(await sha256Hex(data)).toBe(await nodeSha256Hex(data))
  })
})
