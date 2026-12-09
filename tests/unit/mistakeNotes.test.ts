import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import {
  addMistakeNote,
  buildMistakeNotesText,
  clearMistakeNotes,
  deleteMistakeNote,
  listMistakeNotes,
} from '../../src/lib/mistakeNotes'
import type { Card } from '../../src/types/card'

function makeCard(id: string, name: string): Card {
  return {
    id,
    name,
    nameKana: '',
    type: 'liver',
    classes: ['sol'],
    colors: ['R'],
    triggerColors: [],
    tags: [],
    limited: null,
    irisOne: false,
    keywords: [],
    text: '',
    relatedLivers: [],
    products: [],
    printings: [{ printingId: `${id}-C`, rarity: 'C', image: `${id}-C` }],
  }
}

describe('mistakeNotes', () => {
  beforeEach(async () => {
    await db.mistakeNotes.clear()
  })

  it('追加した誤りメモは、カード番号・メモ・日時を持つ', async () => {
    const note = await addMistakeNote('NJ-DM01-001', '効果テキストが違う')
    expect(note).toMatchObject({ cardId: 'NJ-DM01-001', memo: '効果テキストが違う' })
    expect(typeof note.id).toBe('string')
    expect(typeof note.createdAt).toBe('string')
  })

  it('一覧は新しい順で返す', async () => {
    await db.mistakeNotes.bulkPut([
      { id: 'A', cardId: 'NJ-DM01-001', memo: '古いメモ', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'B', cardId: 'NJ-DM01-002', memo: '新しいメモ', createdAt: '2026-02-01T00:00:00.000Z' },
    ])

    const notes = await listMistakeNotes()

    expect(notes.map((n) => n.id)).toEqual(['B', 'A'])
  })

  it('1件だけ削除できる', async () => {
    const note = await addMistakeNote('NJ-DM01-001', 'メモ')
    await addMistakeNote('NJ-DM01-002', '別のメモ')

    await deleteMistakeNote(note.id)

    const notes = await listMistakeNotes()
    expect(notes).toHaveLength(1)
    expect(notes[0].cardId).toBe('NJ-DM01-002')
  })

  it('すべて削除できる', async () => {
    await addMistakeNote('NJ-DM01-001', 'メモ1')
    await addMistakeNote('NJ-DM01-002', 'メモ2')

    await clearMistakeNotes()

    expect(await listMistakeNotes()).toEqual([])
  })

  it('まとめてコピー用に「番号 名前：メモ」の形にする', async () => {
    const cardsById = new Map([
      ['NJ-DM01-001', makeCard('NJ-DM01-001', 'はじまりのひかり・ノア')],
    ])
    const note1 = await addMistakeNote('NJ-DM01-001', '効果テキストが違う')
    const note2 = await addMistakeNote('NJ-DM99-999', '存在しないカード番号')

    const text = buildMistakeNotesText([note1, note2], cardsById)

    expect(text).toBe(
      'NJ-DM01-001 はじまりのひかり・ノア：効果テキストが違う\n' + 'NJ-DM99-999 不明なカード：存在しないカード番号',
    )
  })
})
