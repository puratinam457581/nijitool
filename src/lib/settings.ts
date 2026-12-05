// 設定の読み書き（CONTENTS.md 5-11）。SettingsScreen から呼ぶ
import { db } from './db'

export type DeckOrientation = '10x5' | '5x10'

export interface Settings {
  autoSaveDeck: boolean
  deckOrientation: DeckOrientation
  /** 最後にバックアップを書き出した日時（ISO8601）。まだ書き出していなければ無い */
  lastBackupAt?: string
}

const DEFAULT_SETTINGS: Settings = { autoSaveDeck: true, deckOrientation: '10x5' }

export async function getSettings(): Promise<Settings> {
  const row = await db.settings.get('main')
  if (!row) return DEFAULT_SETTINGS
  return {
    autoSaveDeck: row.autoSaveDeck,
    deckOrientation: row.deckOrientation ?? DEFAULT_SETTINGS.deckOrientation,
    lastBackupAt: row.lastBackupAt,
  }
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings()
  const next = { ...current, ...patch }
  await db.settings.put({ id: 'main', ...next })
  return next
}
