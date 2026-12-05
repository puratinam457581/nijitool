import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import { getSettings, updateSettings } from '../../src/lib/settings'

describe('settings', () => {
  beforeEach(async () => {
    await db.settings.clear()
  })

  it('何も保存されていなければ初期値（自動保存オン・デッキ欄10×5）を返す', async () => {
    expect(await getSettings()).toEqual({ autoSaveDeck: true, deckOrientation: '10x5' })
  })

  it('更新した値を保存し、読み返せる', async () => {
    const result = await updateSettings({ autoSaveDeck: false, deckOrientation: '5x10' })
    expect(result).toEqual({ autoSaveDeck: false, deckOrientation: '5x10' })
    expect(await getSettings()).toEqual({ autoSaveDeck: false, deckOrientation: '5x10' })
  })

  it('一部だけ更新しても、他の項目は保たれる', async () => {
    await updateSettings({ autoSaveDeck: false })
    const result = await updateSettings({ deckOrientation: '5x10' })
    expect(result).toEqual({ autoSaveDeck: false, deckOrientation: '5x10' })
  })

  it('向きを持たない古い保存データは10×5として扱う', async () => {
    await db.settings.put({ id: 'main', autoSaveDeck: true })
    expect(await getSettings()).toEqual({ autoSaveDeck: true, deckOrientation: '10x5' })
  })

  it('最後にバックアップを書き出した日時を保存し、読み返せる', async () => {
    const result = await updateSettings({ lastBackupAt: '2026-12-06T00:00:00.000Z' })
    expect(result.lastBackupAt).toBe('2026-12-06T00:00:00.000Z')
    expect((await getSettings()).lastBackupAt).toBe('2026-12-06T00:00:00.000Z')
  })
})
