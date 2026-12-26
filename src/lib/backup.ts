// バックアップファイルの作成・検証・復元（CONTENTS.md 5-11 要素04・7-4、CLAUDE.md 6-7）
// 内容はデッキ・所持枚数・設定・誤りメモ・カードのお気に入り（デッキのお気に入りはデッキに含まれる）
import { isSellRow } from './listSync'
import { type SellRow, type CardPriceRow, type ShoppingItem, type ShoppingMemo, db, type CardFavoriteRow, type MistakeNoteRow, type OwnedCountRow, type SettingsRow } from './db'
import type { Deck } from '../types/deck'
import { SORT_CRITERION_LABEL } from './sort'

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
  /** お気に入り機能が無かった頃のバックアップには無い */
  cardFavorites?: CardFavoriteRow[]
  shoppingItems?: ShoppingItem[]
  shoppingMemos?: ShoppingMemo[]
  cardPrices?: CardPriceRow[]
  sellRows?: SellRow[]
}

/** 端末内の保存内容から、バックアップの中身を組み立てる */
export async function buildBackup(): Promise<BackupFile> {
  const [decks, ownedCounts, settings, mistakeNotes, cardFavorites, shoppingItems, shoppingMemos, cardPrices, sellRows] = await Promise.all([
    db.decks.toArray(),
    db.ownedCounts.toArray(),
    db.settings.get('main'),
    db.mistakeNotes.toArray(),
    db.cardFavorites.toArray(),
    db.shoppingItems.toArray(),
    db.shoppingMemos.toArray(),
    db.cardPrices.toArray(),
    db.sellRows.toArray(),
  ])
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    decks,
    ownedCounts,
    settings: settings ?? null,
    mistakeNotes,
    cardFavorites,
    shoppingItems,
    shoppingMemos,
    cardPrices,
    sellRows,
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isDate(value: unknown): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isNullableId(value: unknown): boolean {
  return value === null || isId(value)
}

function uniqueRows(data: unknown, idField: string, validRow: (row: Record<string, unknown>) => boolean): boolean {
  if (!Array.isArray(data)) return false
  const seen = new Set<string>()
  for (const row of data) {
    if (!isRecord(row)) return false
    const id = row[idField]
    if (!isId(id) || seen.has(id) || !validRow(row)) return false
    seen.add(id)
  }
  return true
}

function validSettings(settings: unknown): boolean {
  if (settings === null) return true
  if (!isRecord(settings) || settings.id !== 'main' || typeof settings.autoSaveDeck !== 'boolean') return false
  if (settings.deckOrientation !== undefined && settings.deckOrientation !== '10x5' && settings.deckOrientation !== '5x10') return false
  if (settings.lastBackupAt !== undefined && !isDate(settings.lastBackupAt)) return false
  if (settings.secondarySortCriterion !== undefined && settings.secondarySortCriterion !== 'none'
    && !(typeof settings.secondarySortCriterion === 'string' && Object.hasOwn(SORT_CRITERION_LABEL, settings.secondarySortCriterion))) return false
  const flags = ['showOwnedCount', 'showCheckMark', 'showMistakeNote', 'showOwnedStatusFilter',
    'showBackupReminder', 'dirtySinceBackup', 'persistFilterState']
  return flags.every(key => settings[key] === undefined || typeof settings[key] === 'boolean')
}

function validateBackup(data: unknown): asserts data is BackupFile {
  if (!isRecord(data) || data.format !== BACKUP_FORMAT) {
    throw new Error('このファイルはバックアップとして読み込めません')
  }
  if (data.version !== BACKUP_VERSION) throw new Error('このバックアップの版には対応していません')

  const decksValid = uniqueRows(data.decks, 'id', deck =>
    typeof deck.name === 'string' && typeof deck.memo === 'string'
    && isDate(deck.createdAt) && isDate(deck.updatedAt)
    && isNullableId(deck.channelId)
    && (deck.channelPrintingId === undefined || isNullableId(deck.channelPrintingId))
    && Array.isArray(deck.cards) && deck.cards.every(entry => isRecord(entry) && isId(entry.cardId)
      && isId(entry.printingId) && typeof entry.count === 'number' && Number.isSafeInteger(entry.count) && entry.count > 0))
  const ownedValid = uniqueRows(data.ownedCounts, 'printingId', row =>
    typeof row.count === 'number' && Number.isInteger(row.count) && row.count >= 0 && row.count <= 99)
  const notesValid = data.mistakeNotes === undefined || uniqueRows(data.mistakeNotes, 'id', row =>
    isId(row.cardId) && typeof row.memo === 'string' && isDate(row.createdAt))
  const favoritesValid = data.cardFavorites === undefined || uniqueRows(data.cardFavorites, 'printingId', () => true)
  const shoppingValid = data.shoppingItems === undefined || uniqueRows(data.shoppingItems, 'id', row =>
    typeof row.bought === 'boolean' && Number.isInteger(row.quantity) && isDate(row.createdAt) && isDate(row.updatedAt))
  const memosValid = data.shoppingMemos === undefined || uniqueRows(data.shoppingMemos, 'id', row =>
    typeof row.name === 'string' && typeof row.createdAt === 'string' && isDate(row.updatedAt))
  const pricesValid = data.cardPrices === undefined || uniqueRows(data.cardPrices, 'printingId', row =>
    typeof row.price === 'number' && Number.isInteger(row.price) && row.price >= 0)
  const sellValid = data.sellRows === undefined || uniqueRows(data.sellRows, 'id', row => isSellRow(row))
  if (!sellValid || !memosValid || !pricesValid || !shoppingValid || !favoritesValid || !isDate(data.exportedAt) || !decksValid || !ownedValid || !validSettings(data.settings) || !notesValid) {
    throw new Error('バックアップに不足または不正な項目があるため、復元できません')
  }
}

/** バックアップとして読み込めない内容なら例外を投げる（CONTENTS.md 6. メッセージ文言19） */
export function parseBackupFile(text: string): BackupFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('このファイルはバックアップとして読み込めません')
  }
  validateBackup(data)
  return data
}

/** 今のデッキ・所持枚数・設定・誤りメモを、バックアップの内容で置き換える */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  validateBackup(backup)
  await db.transaction('rw', [db.decks, db.ownedCounts, db.settings, db.mistakeNotes, db.deckSync, db.cardFavorites, db.favoriteSync, db.ownedSync, db.shoppingItems, db.shoppingSync, db.shoppingMemos, db.memoSync, db.cardPrices, db.priceSync, db.sellRows, db.sellSync], async () => {
    await db.decks.clear()
    await db.decks.bulkPut(backup.decks)
    // 復元ファイルに含まれないデッキをクラウドから削除しない。
    await db.deckSync.delete('main')
    await db.ownedCounts.clear()
    await db.ownedCounts.bulkPut(backup.ownedCounts)
    if (backup.settings) {
      await db.settings.put(backup.settings)
    }
    await db.mistakeNotes.clear()
    if (backup.mistakeNotes) {
      await db.mistakeNotes.bulkPut(backup.mistakeNotes)
    }
    // 次の同期ではクラウドと足し合わせる（復元でクラウドのお気に入り・所持枚数を消さない）
    await db.favoriteSync.delete('main')
    await db.ownedSync.delete('main')
    await db.shoppingSync.delete('main')
    await db.memoSync.delete('main')
    await db.priceSync.delete('main')
    await db.sellSync.delete('main')
    if (backup.sellRows) {
      await db.sellRows.clear()
      await db.sellRows.bulkPut(backup.sellRows)
    }
    if (backup.shoppingMemos) {
      await db.shoppingMemos.clear()
      await db.shoppingMemos.bulkPut(backup.shoppingMemos)
    }
    if (backup.cardPrices) {
      await db.cardPrices.clear()
      await db.cardPrices.bulkPut(backup.cardPrices)
    }
    if (backup.shoppingItems) {
      await db.shoppingItems.clear()
      await db.shoppingItems.bulkPut(backup.shoppingItems)
    }
    if (backup.cardFavorites) {
      await db.cardFavorites.clear()
      await db.cardFavorites.bulkPut(backup.cardFavorites)
    }
  })
}
