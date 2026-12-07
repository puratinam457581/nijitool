// 設定の読み書き（CONTENTS.md 5-11）。SettingsScreen から呼ぶ
import { db } from './db'
import type { SecondarySortCriterion } from './sort'

export type DeckOrientation = '10x5' | '5x10'

export interface Settings {
  autoSaveDeck: boolean
  deckOrientation: DeckOrientation
  /** 最後にバックアップを書き出した日時（ISO8601）。まだ書き出していなければ無い */
  lastBackupAt?: string
  /** カードの右下・カード詳細に所持枚数を表示するか（CONTENTS.md 5-11 項目01） */
  showOwnedCount: boolean
  /** カード詳細に「要確認」の印とメモを表示するか */
  showCheckMark: boolean
  /** カード詳細の「誤りをメモ」ボタンと、設定画面の誤りメモ欄を表示するか */
  showMistakeNote: boolean
  /** 絞り込みダイアログに「所持状況」の項目を表示するか */
  showOwnedStatusFilter: boolean
  /** バックアップのお知らせの帯を表示するか */
  showBackupReminder: boolean
  /** 最後のバックアップ書き出し以降に、デッキか所持枚数を変えたか（お知らせの帯の判定に使う） */
  dirtySinceBackup: boolean
  /** カード一覧の絞り込み条件を、次回開いたときも覚えておくか（v2→v1に繰り上げ。初期値オフ） */
  persistFilterState: boolean
  /** 並べ替えの第2基準（第1基準が同点のときに使う。並べ替えダイアログからは選べず、ここだけで選ぶ。2026-12-07） */
  secondarySortCriterion: SecondarySortCriterion
}

export const DEFAULT_SETTINGS: Settings = {
  autoSaveDeck: true,
  deckOrientation: '10x5',
  showOwnedCount: true,
  showCheckMark: true,
  showMistakeNote: true,
  showOwnedStatusFilter: true,
  showBackupReminder: true,
  dirtySinceBackup: false,
  persistFilterState: false,
  secondarySortCriterion: 'level',
}

export async function getSettings(): Promise<Settings> {
  const row = await db.settings.get('main')
  if (!row) return DEFAULT_SETTINGS
  return {
    autoSaveDeck: row.autoSaveDeck,
    deckOrientation: row.deckOrientation ?? DEFAULT_SETTINGS.deckOrientation,
    lastBackupAt: row.lastBackupAt,
    showOwnedCount: row.showOwnedCount ?? DEFAULT_SETTINGS.showOwnedCount,
    showCheckMark: row.showCheckMark ?? DEFAULT_SETTINGS.showCheckMark,
    showMistakeNote: row.showMistakeNote ?? DEFAULT_SETTINGS.showMistakeNote,
    showOwnedStatusFilter: row.showOwnedStatusFilter ?? DEFAULT_SETTINGS.showOwnedStatusFilter,
    showBackupReminder: row.showBackupReminder ?? DEFAULT_SETTINGS.showBackupReminder,
    dirtySinceBackup: row.dirtySinceBackup ?? DEFAULT_SETTINGS.dirtySinceBackup,
    persistFilterState: row.persistFilterState ?? DEFAULT_SETTINGS.persistFilterState,
    secondarySortCriterion: row.secondarySortCriterion ?? DEFAULT_SETTINGS.secondarySortCriterion,
  }
}

/** デッキの保存・所持枚数の変更のたびに呼ぶ。バックアップのお知らせの帯の判定に使う */
export async function markDirtySinceBackup(): Promise<void> {
  await updateSettings({ dirtySinceBackup: true })
}

/**
 * バックアップのお知らせの帯を出すべきか（CONTENTS.md 全体メモ）。
 * 「最後のバックアップから14日以上」「その間にデッキか所持枚数を変えた」の両方を満たすときだけ出す。
 * まだ一度もバックアップしていないときは、日数にかかわらず変更があれば出す
 */
export function shouldShowBackupReminder(settings: Settings, now: Date = new Date()): boolean {
  if (!settings.showBackupReminder || !settings.dirtySinceBackup) return false
  if (!settings.lastBackupAt) return true
  const daysSince = (now.getTime() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24)
  return daysSince >= 14
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings()
  const next = { ...current, ...patch }
  await db.settings.put({ id: 'main', ...next })
  return next
}
