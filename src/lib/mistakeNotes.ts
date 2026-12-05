// 誤りメモの読み書き（CONTENTS.md 5-03 要素09・5-12 画面：誤りメモ一覧）
import { db, type MistakeNoteRow } from './db'
import type { Card } from '../types/card'

/** 新しい順で返す */
export async function listMistakeNotes(): Promise<MistakeNoteRow[]> {
  const notes = await db.mistakeNotes.toArray()
  return notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function addMistakeNote(cardId: string, memo: string): Promise<MistakeNoteRow> {
  const note: MistakeNoteRow = {
    id: crypto.randomUUID(),
    cardId,
    memo,
    createdAt: new Date().toISOString(),
  }
  await db.mistakeNotes.add(note)
  return note
}

export async function deleteMistakeNote(id: string): Promise<void> {
  await db.mistakeNotes.delete(id)
}

export async function clearMistakeNotes(): Promise<void> {
  await db.mistakeNotes.clear()
}

/** まとめてコピー用のテキスト（CONTENTS.md 5-12 要素02）。「番号 名前：メモ」を1行ずつ */
export function buildMistakeNotesText(notes: MistakeNoteRow[], cardsById: Map<string, Card>): string {
  return notes
    .map((note) => `${note.cardId} ${cardsById.get(note.cardId)?.name ?? '不明なカード'}：${note.memo}`)
    .join('\n')
}
