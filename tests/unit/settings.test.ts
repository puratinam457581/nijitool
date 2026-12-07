import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import { DEFAULT_SETTINGS, getSettings, shouldShowBackupReminder, updateSettings } from '../../src/lib/settings'

describe('settings', () => {
  beforeEach(async () => {
    await db.settings.clear()
  })

  it('何も保存されていなければ初期値（自動保存オン・デッキ欄10×5・機能の表示は全てオン）を返す', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('更新した値を保存し、読み返せる', async () => {
    const result = await updateSettings({ autoSaveDeck: false, deckOrientation: '5x10' })
    expect(result).toEqual({ ...DEFAULT_SETTINGS, autoSaveDeck: false, deckOrientation: '5x10' })
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, autoSaveDeck: false, deckOrientation: '5x10' })
  })

  it('一部だけ更新しても、他の項目は保たれる', async () => {
    await updateSettings({ autoSaveDeck: false })
    const result = await updateSettings({ deckOrientation: '5x10' })
    expect(result).toEqual({ ...DEFAULT_SETTINGS, autoSaveDeck: false, deckOrientation: '5x10' })
  })

  it('向きを持たない古い保存データは10×5として扱う', async () => {
    await db.settings.put({ id: 'main', autoSaveDeck: true })
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, autoSaveDeck: true, deckOrientation: '10x5' })
  })

  it('並べ替えの第2基準を持たない古い保存データはLvとして扱う', async () => {
    await db.settings.put({ id: 'main', autoSaveDeck: true })
    expect((await getSettings()).secondarySortCriterion).toBe('level')
  })

  it('並べ替えの第2基準を更新し、読み返せる', async () => {
    const result = await updateSettings({ secondarySortCriterion: 'none' })
    expect(result.secondarySortCriterion).toBe('none')
    expect((await getSettings()).secondarySortCriterion).toBe('none')
  })

  it('最後にバックアップを書き出した日時を保存し、読み返せる', async () => {
    const result = await updateSettings({ lastBackupAt: '2026-12-06T00:00:00.000Z' })
    expect(result.lastBackupAt).toBe('2026-12-06T00:00:00.000Z')
    expect((await getSettings()).lastBackupAt).toBe('2026-12-06T00:00:00.000Z')
  })

  it('「機能の表示」切替だけを更新しても、他の項目は保たれる', async () => {
    await updateSettings({ autoSaveDeck: false })
    const result = await updateSettings({ showOwnedCount: false, showCheckMark: false })
    expect(result).toEqual({
      ...DEFAULT_SETTINGS,
      autoSaveDeck: false,
      showOwnedCount: false,
      showCheckMark: false,
    })
  })

  it('古い保存データ（show*を持たない）は全てオンとして扱う', async () => {
    await db.settings.put({ id: 'main', autoSaveDeck: true })
    const result = await getSettings()
    expect(result.showOwnedCount).toBe(true)
    expect(result.showCheckMark).toBe(true)
    expect(result.showMistakeNote).toBe(true)
    expect(result.showOwnedStatusFilter).toBe(true)
    expect(result.showBackupReminder).toBe(true)
    expect(result.persistFilterState).toBe(false)
  })
})

describe('shouldShowBackupReminder', () => {
  const now = new Date('2026-12-20T00:00:00.000Z')

  it('切替がオフなら出さない', () => {
    expect(
      shouldShowBackupReminder({ ...DEFAULT_SETTINGS, showBackupReminder: false, dirtySinceBackup: true }, now),
    ).toBe(false)
  })

  it('変更が無ければ（dirtySinceBackupがfalse）出さない', () => {
    expect(shouldShowBackupReminder({ ...DEFAULT_SETTINGS, dirtySinceBackup: false }, now)).toBe(false)
  })

  it('一度もバックアップしていなければ、変更があればすぐ出す', () => {
    expect(
      shouldShowBackupReminder({ ...DEFAULT_SETTINGS, lastBackupAt: undefined, dirtySinceBackup: true }, now),
    ).toBe(true)
  })

  it('最後のバックアップから14日未満なら出さない', () => {
    expect(
      shouldShowBackupReminder(
        { ...DEFAULT_SETTINGS, lastBackupAt: '2026-12-10T00:00:00.000Z', dirtySinceBackup: true },
        now,
      ),
    ).toBe(false)
  })

  it('最後のバックアップから14日以上なら出す', () => {
    expect(
      shouldShowBackupReminder(
        { ...DEFAULT_SETTINGS, lastBackupAt: '2026-12-06T00:00:00.000Z', dirtySinceBackup: true },
        now,
      ),
    ).toBe(true)
  })
})
