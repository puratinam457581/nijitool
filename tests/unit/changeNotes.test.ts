import { beforeEach, describe, expect, it } from 'vitest'
import {
  addChangeNote,
  buildChangeNotesText,
  clearChangeNotes,
  deleteChangeNote,
  listChangeNotes,
} from '../../src/lib/changeNotes'
import { db } from '../../src/lib/db'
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

describe('changeNotes', () => {
  beforeEach(async () => {
    await db.changeNotes.clear()
  })

  it('追加した変更メモは、カード番号・メモ・日時を持つ', async () => {
    const note = await addChangeNote('NJ-DM01-001', 'パワーが5000→6000に変わった')
    expect(note).toMatchObject({ cardId: 'NJ-DM01-001', memo: 'パワーが5000→6000に変わった' })
    expect(typeof note.id).toBe('string')
    expect(typeof note.createdAt).toBe('string')
  })

  it('一覧は新しい順で返す', async () => {
    await db.changeNotes.bulkPut([
      { id: 'A', cardId: 'NJ-DM01-001', memo: '古いメモ', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'B', cardId: 'NJ-DM01-002', memo: '新しいメモ', createdAt: '2026-02-01T00:00:00.000Z' },
    ])

    const notes = await listChangeNotes()

    expect(notes.map((n) => n.id)).toEqual(['B', 'A'])
  })

  it('1件だけ削除できる', async () => {
    const note = await addChangeNote('NJ-DM01-001', 'メモ')
    await addChangeNote('NJ-DM01-002', '別のメモ')

    await deleteChangeNote(note.id)

    const notes = await listChangeNotes()
    expect(notes).toHaveLength(1)
    expect(notes[0].cardId).toBe('NJ-DM01-002')
  })

  it('すべて削除できる', async () => {
    await addChangeNote('NJ-DM01-001', 'メモ1')
    await addChangeNote('NJ-DM01-002', 'メモ2')

    await clearChangeNotes()

    expect(await listChangeNotes()).toEqual([])
  })

  it('まとめてコピー用に「番号 名前：メモ」の形にする', async () => {
    const cardsById = new Map([['NJ-DM01-001', makeCard('NJ-DM01-001', 'はじまりのひかり・ノア')]])
    const note1 = await addChangeNote('NJ-DM01-001', 'パワーが変わった')
    const note2 = await addChangeNote('NJ-DM99-999', '存在しないカード番号')

    const text = buildChangeNotesText([note1, note2], cardsById)

    expect(text).toBe('NJ-DM01-001 はじまりのひかり・ノア：パワーが変わった\n' + 'NJ-DM99-999 不明なカード：存在しないカード番号')
  })
})
