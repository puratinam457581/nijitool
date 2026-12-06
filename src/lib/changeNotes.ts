// 変更メモの読み書き（docs/実装の順番.md項目11。誤りメモ（src/lib/mistakeNotes.ts）と同じ発想・同じ形）
import { db, type ChangeNoteRow } from './db'
import type { Card } from '../types/card'

/** 新しい順で返す */
export async function listChangeNotes(): Promise<ChangeNoteRow[]> {
  const notes = await db.changeNotes.toArray()
  return notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function addChangeNote(cardId: string, memo: string): Promise<ChangeNoteRow> {
  const note: ChangeNoteRow = {
    id: crypto.randomUUID(),
    cardId,
    memo,
    createdAt: new Date().toISOString(),
  }
  await db.changeNotes.add(note)
  return note
}

export async function deleteChangeNote(id: string): Promise<void> {
  await db.changeNotes.delete(id)
}

export async function clearChangeNotes(): Promise<void> {
  await db.changeNotes.clear()
}

/** まとめてコピー用のテキスト。「番号 名前：メモ」を1行ずつ */
export function buildChangeNotesText(notes: ChangeNoteRow[], cardsById: Map<string, Card>): string {
  return notes
    .map((note) => `${note.cardId} ${cardsById.get(note.cardId)?.name ?? '不明なカード'}：${note.memo}`)
    .join('\n')
}
