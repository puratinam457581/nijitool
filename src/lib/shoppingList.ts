// 買い物メモ（カードと自由記入）。購入済みにすると所持枚数へ足し、外すと戻す
import { db, type ShoppingItem } from './db'
import { clampOwnedCount } from './ownedCounts'
import { markDirtySinceBackup } from './settings'
import type { Card } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

export const MAX_TEXT_LENGTH = 100

const now = () => new Date().toISOString()
const clampQuantity = (quantity: number) => Math.max(1, Math.min(99, Math.round(quantity)))

/** まだ買っていないカードの行。同じカード・同じイラストは1行にまとめる（null＝どれでもよい） */
export function cardRowId(cardId: string, printingId: string | null): string {
  return `card:${cardId}:${printingId ?? 'any'}`
}

async function putCardRow(cardId: string, printingId: string | null, addQuantity: number) {
  const id = cardRowId(cardId, printingId)
  const current = await db.shoppingItems.get(id)
  await db.shoppingItems.put({
    id, cardId, printingId, bought: false,
    quantity: clampQuantity((current?.quantity ?? 0) + addQuantity),
    createdAt: current?.createdAt ?? now(),
    updatedAt: now(),
  })
}

export async function addCardToShopping(cardId: string, printingId: string | null, quantity: number): Promise<void> {
  await db.transaction('rw', db.shoppingItems, () => putCardRow(cardId, printingId, clampQuantity(quantity)))
  void markDirtySinceBackup()
}

export async function addFreeItem(text: string): Promise<void> {
  const trimmed = text.trim().slice(0, MAX_TEXT_LENGTH)
  if (!trimmed) return
  await db.shoppingItems.put({ id: `free:${crypto.randomUUID()}`, text: trimmed, quantity: 1, bought: false, createdAt: now(), updatedAt: now() })
  void markDirtySinceBackup()
}

export async function setItemQuantity(id: string, quantity: number): Promise<void> {
  await db.shoppingItems.update(id, { quantity: clampQuantity(quantity), updatedAt: now() })
  void markDirtySinceBackup()
}

/** 欲しいイラストを変える。変えた先の行があれば1行にまとめる */
export async function setItemPrinting(item: ShoppingItem, printingId: string | null): Promise<void> {
  if (!item.cardId || item.bought || item.printingId === printingId) return
  const cardId = item.cardId
  await db.transaction('rw', db.shoppingItems, async () => {
    await db.shoppingItems.delete(item.id)
    await putCardRow(cardId, printingId, item.quantity)
  })
  void markDirtySinceBackup()
}

/**
 * 購入済みにする。カードは買った枚数を所持枚数に足し、残りはメモに残す。
 * どれでもよい行は、買ったイラスト（boughtPrintingId）の指定が必要
 */
export async function buyItem(id: string, count: number, boughtPrintingId?: string): Promise<void> {
  await db.transaction('rw', db.shoppingItems, db.ownedCounts, async () => {
    const item = await db.shoppingItems.get(id)
    if (!item || item.bought) return
    if (!item.cardId) {
      await db.shoppingItems.put({ ...item, bought: true, updatedAt: now() })
      return
    }
    const printingId = item.printingId ?? boughtPrintingId
    if (!printingId) return
    const bought = Math.min(item.quantity, clampQuantity(count))
    const owned = (await db.ownedCounts.get(printingId))?.count ?? 0
    const nextOwned = clampOwnedCount(owned + bought)
    await db.ownedCounts.put({ printingId, count: nextOwned })
    if (bought === item.quantity) await db.shoppingItems.delete(id)
    else await db.shoppingItems.put({ ...item, quantity: item.quantity - bought, updatedAt: now() })
    await db.shoppingItems.put({
      id: `done:${crypto.randomUUID()}`, cardId: item.cardId, printingId: item.printingId, bought: true,
      quantity: bought, boughtPrintingId: printingId, added: nextOwned - owned,
      createdAt: item.createdAt, updatedAt: now(),
    })
  })
  void markDirtySinceBackup()
}

/** 購入済みを外す。足した分の所持枚数を戻し、まだ買っていない行に戻す */
export async function unbuyItem(id: string): Promise<void> {
  await db.transaction('rw', db.shoppingItems, db.ownedCounts, async () => {
    const item = await db.shoppingItems.get(id)
    if (!item?.bought) return
    if (!item.cardId) {
      await db.shoppingItems.put({ ...item, bought: false, updatedAt: now() })
      return
    }
    if (item.boughtPrintingId && item.added) {
      const owned = (await db.ownedCounts.get(item.boughtPrintingId))?.count ?? 0
      await db.ownedCounts.put({ printingId: item.boughtPrintingId, count: clampOwnedCount(owned - item.added) })
    }
    await db.shoppingItems.delete(id)
    await putCardRow(item.cardId, item.printingId ?? null, item.quantity)
  })
  void markDirtySinceBackup()
}

export async function removeItem(id: string): Promise<void> {
  await db.shoppingItems.delete(id)
  void markDirtySinceBackup()
}

/** 購入済みの行を片付ける。所持枚数はそのまま */
export async function clearBoughtItems(): Promise<void> {
  await db.shoppingItems.filter((item) => item.bought).delete()
  void markDirtySinceBackup()
}

/**
 * デッキに足りないカード。同じカード番号はイラスト違いも持っている分に数える。
 * チャンネルカードも、持っていなければ1枚
 */
export function deckShortfall(
  entries: DeckCardEntry[],
  channelId: string | null,
  cardsById: Map<string, Card>,
  ownedCountByPrintingId: Map<string, number>,
): { cardId: string; count: number }[] {
  const needed = new Map<string, number>()
  if (channelId) needed.set(channelId, 1)
  for (const entry of entries) needed.set(entry.cardId, (needed.get(entry.cardId) ?? 0) + entry.count)
  return [...needed].flatMap(([cardId, count]) => {
    const card = cardsById.get(cardId)
    if (!card) return []
    const owned = card.printings.reduce((sum, p) => sum + (ownedCountByPrintingId.get(p.printingId) ?? 0), 0)
    return count > owned ? [{ cardId, count: count - owned }] : []
  })
}

/**
 * デッキの不足分をメモに足し、増えた枚数を返す。
 * もうメモにある分は数えるので、何度押しても二重にならない（複数のデッキは、多い方に合わせる）
 */
export async function addDeckShortfall(shortfall: { cardId: string; count: number }[]): Promise<number> {
  let added = 0
  await db.transaction('rw', db.shoppingItems, async () => {
    const items = await db.shoppingItems.toArray()
    for (const { cardId, count } of shortfall) {
      const listed = items
        .filter((item) => item.cardId === cardId && !item.bought)
        .reduce((sum, item) => sum + item.quantity, 0)
      if (count <= listed) continue
      await putCardRow(cardId, null, count - listed)
      added += count - listed
    }
  })
  if (added) void markDirtySinceBackup()
  return added
}
