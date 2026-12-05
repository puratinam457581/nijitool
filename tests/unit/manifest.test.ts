import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { encryptKeyCheck } from '../../scripts/lib/crypto.ts'
import { buildManifest, loadOrCreateSalt } from '../../scripts/lib/manifest.ts'

let dir: string | undefined

afterEach(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true })
    dir = undefined
  }
})

describe('loadOrCreateSalt', () => {
  it('manifest.jsonが無いときは新しいsaltを作る', () => {
    dir = mkdtempSync(path.join(tmpdir(), 'nijitool-test-'))
    const manifestPath = path.join(dir, 'manifest.json')
    const salt = loadOrCreateSalt(manifestPath)
    expect(salt).toHaveLength(16)
  })

  it('manifest.jsonが既にあるときは、そのsaltをそのまま再利用する', async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'nijitool-test-'))
    const manifestPath = path.join(dir, 'manifest.json')
    const firstSalt = loadOrCreateSalt(manifestPath)
    const keyCheck = await encryptKeyCheck(
      await import('../../scripts/lib/crypto.ts').then((m) => m.deriveKey('pw', firstSalt)),
    )
    const manifest = buildManifest({ version: '1', salt: firstSalt, keyCheck, products: [] })
    writeFileSync(manifestPath, JSON.stringify(manifest))

    const secondSalt = loadOrCreateSalt(manifestPath)
    expect(secondSalt).toEqual(firstSalt)
  })
})

describe('buildManifest', () => {
  it('saltをbase64にしてpbkdf2のパラメータを含める', async () => {
    const salt = new Uint8Array(16).fill(1)
    const { deriveKey } = await import('../../scripts/lib/crypto.ts')
    const keyCheck = await encryptKeyCheck(await deriveKey('pw', salt))
    const manifest = buildManifest({ version: '2026.01.01', salt, keyCheck, products: [] })

    expect(manifest.version).toBe('2026.01.01')
    expect(manifest.pbkdf2).toEqual({ iterations: 600_000, hash: 'SHA-256' })
    expect(Buffer.from(manifest.salt, 'base64')).toEqual(Buffer.from(salt))
  })
})
