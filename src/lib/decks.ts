// デッキの保存・一覧・複製など（CONTENTS.md 5-06）
import { db } from './db'
import { markDirtySinceBackup } from './settings'
import type { Deck } from '../types/deck'

export type DeckSortOrder = 'updatedAt' | 'name' | 'createdAt'

const DEFAULT_DECK_NAME = '無題のデッキ'

/** 既存の名前と重ならないよう、必要なら「（2）」のように番号を付ける */
export function uniqueDeckName(baseName: string, existingNames: string[]): string {
  if (!existingNames.includes(baseName)) return baseName
  let n = 2
  while (existingNames.includes(`${baseName}（${n}）`)) n += 1
  return `${baseName}（${n}）`
}

/** デッキに入っている総枚数 */
export function deckCardCount(deck: Deck): number {
  return deck.cards.reduce((sum, entry) => sum + entry.count, 0)
}

export function sortDecks(decks: Deck[], order: DeckSortOrder): Deck[] {
  const sorted = [...decks]
  switch (order) {
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'ja'))
      break
    case 'createdAt':
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      break
    case 'updatedAt':
    default:
      sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      break
  }
  // お気に入りは常に上。お気に入り同士・それ以外同士は、選んだ並び順のまま
  return sorted.sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite))
}

export async function listDecks(): Promise<Deck[]> {
  return db.decks.toArray()
}

export async function getDeck(id: string): Promise<Deck | undefined> {
  return db.decks.get(id)
}

/** デッキの中身をまとめて保存する（更新日時は呼び出し時刻にする） */
export async function saveDeck(deck: Deck, editing?: Deck): Promise<Deck> {
  const saved = await db.transaction('rw', db.decks, async () => {
    const now = new Date().toISOString()
    const current = editing && await db.decks.get(editing.id)
    // お気に入りの付け外しは、中身の編集とは数えない
    const content = (row?: Deck) => JSON.stringify({ ...row, favorite: undefined })
    const diverged = editing && (!current || content(current) !== content(editing))
    const row: Deck = diverged
      ? { ...deck, id: crypto.randomUUID(), name: deck.name + '（端末の変更）', createdAt: now, updatedAt: now }
      : { ...deck, updatedAt: now }
    if (!diverged && current) {
      if (current.favorite) row.favorite = true
      else delete row.favorite
    }
    await db.decks.put(row)
    return row
  })
  void markDirtySinceBackup()
  return saved
}

/** デッキコードを読み込んで、新しいデッキとして保存する（CONTENTS.md 5-10 要素03） */
export async function importDeck(decoded: Pick<Deck, 'channelId' | 'cards'> & { name: string }): Promise<Deck> {
  const existingNames = (await listDecks()).map((deck) => deck.name)
  const now = new Date().toISOString()
  const deck: Deck = {
    id: crypto.randomUUID(),
    name: uniqueDeckName(decoded.name || DEFAULT_DECK_NAME, existingNames),
    memo: '',
    channelId: decoded.channelId,
    // デッキコードにはチャンネルの印刷違いを含めない（docs/仕様_デッキコード.md）ため、読み込み後は通常版扱いにする
    channelPrintingId: null,
    cards: decoded.cards,
    createdAt: now,
    updatedAt: now,
  }
  await db.decks.add(deck)
  void markDirtySinceBackup()
  return deck
}

export async function createDeck(
  channelId: string | null,
  name?: string,
  channelPrintingId?: string | null,
): Promise<Deck> {
  const existingNames = (await listDecks()).map((deck) => deck.name)
  const now = new Date().toISOString()
  const deck: Deck = {
    id: crypto.randomUUID(),
    name: uniqueDeckName(name?.trim() || DEFAULT_DECK_NAME, existingNames),
    memo: '',
    channelId,
    channelPrintingId: channelPrintingId ?? null,
    cards: [],
    createdAt: now,
    updatedAt: now,
  }
  await db.decks.add(deck)
  void markDirtySinceBackup()
  return deck
}

export async function duplicateDeck(source: Deck): Promise<Deck> {
  const existingNames = (await listDecks()).map((deck) => deck.name)
  const now = new Date().toISOString()
  const deck: Deck = {
    ...source,
    id: crypto.randomUUID(),
    name: uniqueDeckName(source.name, existingNames),
    cards: source.cards.map((entry) => ({ ...entry })),
    createdAt: now,
    updatedAt: now,
  }
  // 複製はお気に入りを引き継がない
  delete deck.favorite
  await db.decks.add(deck)
  void markDirtySinceBackup()
  return deck
}

export async function renameDeck(id: string, name: string): Promise<void> {
  await db.decks.update(id, { name, updatedAt: new Date().toISOString() })
  void markDirtySinceBackup()
}

export async function deleteDeck(id: string): Promise<void> {
  await db.decks.delete(id)
  void markDirtySinceBackup()
}
