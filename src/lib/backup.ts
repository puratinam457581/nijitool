// バックアップファイルの作成・検証・復元（CONTENTS.md 5-11 要素04・7-4、CLAUDE.md 6-7）
// 内容はデッキ・所持枚数・設定・誤りメモ
import { db, type MistakeNoteRow, type OwnedCountRow, type SettingsRow } from './db'
import type { Deck } from '../types/deck'

export const BACKUP_FORMAT = 'nijitool-backup'
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  decks: Deck[]
  ownedCounts: OwnedCountRow[]
  settings: SettingsRow | null
  /** 古い版（誤りメモ機能が無かった頃）のバックアップには無いことがある */
  mistakeNotes?: MistakeNoteRow[]
}

/** 端末内の保存内容から、バックアップの中身を組み立てる */
export async function buildBackup(): Promise<BackupFile> {
  const [decks, ownedCounts, settings, mistakeNotes] = await Promise.all([
    db.decks.toArray(),
    db.ownedCounts.toArray(),
    db.settings.get('main'),
    db.mistakeNotes.toArray(),
  ])
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    decks,
    ownedCounts,
    settings: settings ?? null,
    mistakeNotes,
  }
}

/** バックアップの中身を、ブラウザのダウンロードとして保存する（SettingsScreen・バックアップのお知らせの帯で共用） */
export function triggerBackupDownload(backup: BackupFile): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = backupFileName(new Date())
  link.click()
  URL.revokeObjectURL(url)
}

/** 例: nijinana-backup-2026-12-06.json */
export function backupFileName(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `nijinana-backup-${y}-${m}-${d}.json`
}

/** バックアップとして読み込めない内容なら例外を投げる（CONTENTS.md 6. メッセージ文言19） */
export function parseBackupFile(text: string): BackupFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('このファイルはバックアップとして読み込めません')
  }
  const backup = data as Partial<BackupFile> | null
  if (
    typeof backup !== 'object' ||
    backup === null ||
    backup.format !== BACKUP_FORMAT ||
    !Array.isArray(backup.decks) ||
    !Array.isArray(backup.ownedCounts)
  ) {
    throw new Error('このファイルはバックアップとして読み込めません')
  }
  return backup as BackupFile
}

/** 今のデッキ・所持枚数・設定・誤りメモを、バックアップの内容で置き換える */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await db.transaction('rw', db.decks, db.ownedCounts, db.settings, db.mistakeNotes, async () => {
    await db.decks.clear()
    await db.decks.bulkPut(backup.decks)
    await db.ownedCounts.clear()
    await db.ownedCounts.bulkPut(backup.ownedCounts)
    if (backup.settings) {
      await db.settings.put(backup.settings)
    }
    await db.mistakeNotes.clear()
    if (backup.mistakeNotes) {
      await db.mistakeNotes.bulkPut(backup.mistakeNotes)
    }
  })
}
