import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import { buildBackup, backupFileName, parseBackupFile, restoreBackup } from '../../src/lib/backup'
import { createDeck } from '../../src/lib/decks'
import { addMistakeNote } from '../../src/lib/mistakeNotes'

describe('backup', () => {
  beforeEach(async () => {
    await db.decks.clear()
    await db.ownedCounts.clear()
    await db.settings.clear()
    await db.mistakeNotes.clear()
  })

  it('デッキ・所持枚数・設定・誤りメモをまとめて書き出す', async () => {
    const deck = await createDeck(null)
    await db.ownedCounts.put({ printingId: 'NJ-DM01-001-C', count: 2 })
    await db.settings.put({ id: 'main', autoSaveDeck: false, deckOrientation: '5x10' })
    const note = await addMistakeNote('NJ-DM01-001', '効果テキストが違う')

    const backup = await buildBackup()

    expect(backup.format).toBe('nijitool-backup')
    expect(backup.decks.map((d) => d.id)).toEqual([deck.id])
    expect(backup.ownedCounts).toEqual([{ printingId: 'NJ-DM01-001-C', count: 2 }])
    expect(backup.settings).toEqual({ id: 'main', autoSaveDeck: false, deckOrientation: '5x10' })
    expect(backup.mistakeNotes).toEqual([note])
  })

  it('ファイル名は nijinana-backup-YYYY-MM-DD.json の形', () => {
    expect(backupFileName(new Date('2026-12-06T10:00:00'))).toBe('nijinana-backup-2026-12-06.json')
  })

  it('読み込んだ内容を元に、今のデッキ・所持枚数・設定・誤りメモを置き換える', async () => {
    await createDeck(null) // 置き換え前の既存データ
    await db.ownedCounts.put({ printingId: 'OLD', count: 1 })
    await addMistakeNote('NJ-DM01-999', '置き換え前のメモ')

    const backup = await buildBackup() // この時点では decks に1件、ownedCounts に OLD のみ
    backup.decks = [
      {
        id: 'RESTORED',
        name: '復元デッキ',
        memo: '',
        channelId: null,
        cards: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    backup.ownedCounts = [{ printingId: 'NEW', count: 3 }]
    backup.settings = { id: 'main', autoSaveDeck: true, deckOrientation: '5x10' }
    backup.mistakeNotes = [{ id: 'NOTE1', cardId: 'NJ-DM01-001', memo: '復元後のメモ', createdAt: '2026-01-01T00:00:00.000Z' }]

    await restoreBackup(backup)

    expect((await db.decks.toArray()).map((d) => d.id)).toEqual(['RESTORED'])
    expect(await db.ownedCounts.toArray()).toEqual([{ printingId: 'NEW', count: 3 }])
    expect(await db.settings.get('main')).toEqual({ id: 'main', autoSaveDeck: true, deckOrientation: '5x10' })
    expect(await db.mistakeNotes.toArray()).toEqual(backup.mistakeNotes)
  })

  it('誤りメモを持たない古いバックアップでも復元できる（誤りメモは空になる）', async () => {
    await addMistakeNote('NJ-DM01-999', '置き換え前のメモ')
    const backup = await buildBackup()
    delete backup.mistakeNotes

    await restoreBackup(backup)

    expect(await db.mistakeNotes.toArray()).toEqual([])
  })

  it('正しい形式のJSONを読み込める', async () => {
    const backup = await buildBackup()
    expect(parseBackupFile(JSON.stringify(backup))).toEqual(backup)
  })

  it('JSONとして壊れたファイルは例外を投げる', () => {
    expect(() => parseBackupFile('{ invalid json')).toThrow('このファイルはバックアップとして読み込めません')
  })

  it('バックアップの形式でないJSONは例外を投げる', () => {
    expect(() => parseBackupFile(JSON.stringify({ hello: 'world' }))).toThrow(
      'このファイルはバックアップとして読み込めません',
    )
  })

  it('未対応の版や壊れたデッキを復元する前に拒否する', async () => {
    const existing = await createDeck(null)
    const backup = await buildBackup()
    const future = { ...backup, version: 999 }
    const damaged = { ...backup, decks: [{ ...existing, cards: [{ cardId: 'broken' }] }] }

    expect(() => parseBackupFile(JSON.stringify(future))).toThrow('バックアップの版には対応していません')
    expect(() => parseBackupFile(JSON.stringify(damaged))).toThrow('不足または不正な項目')
    await expect(restoreBackup(future)).rejects.toThrow('バックアップの版には対応していません')
    const duplicate = { ...backup, decks: [existing, existing] }
    await expect(restoreBackup(duplicate)).rejects.toThrow('不足または不正な項目')
    expect(await db.decks.get(existing.id)).toEqual(existing)
  })
})
