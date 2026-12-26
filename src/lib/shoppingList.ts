// 買い物メモ（複数。カードと自由記入、目安の金額）。購入済みにすると所持枚数へ足し、外すと戻す
import { db, type ShoppingItem, type ShoppingMemo } from './db'
import { clampOwnedCount } from './ownedCounts'
import { markDirtySinceBackup } from './settings'
import type { Card } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

export const MAX_TEXT_LENGTH = 100
export const MAX_MEMO_NAME_LENGTH = 50
export const MAX_PRICE = 9_999_999
/** ★の付かないノーマル（N）は、金額を入れていなければ設定の値（初期値はこれ）にする */
export const NORMAL_RARITY_PRICE = 50
/** 設定で変えた値は、単価の一覧にこの名前で入れる（単価と一緒に同期・バックアップされる） */
export const NORMAL_PRICE_KEY = 'rarity:N'
export const DEFAULT_MEMO_ID = 'default'
const DEFAULT_MEMO: ShoppingMemo = { id: DEFAULT_MEMO_ID, name: '買い物メモ', createdAt: '', updatedAt: '' }
const LAST_MEMO_KEY = 'nijitool-memo'

export const lastMemoId = () => globalThis.localStorage?.getItem(LAST_MEMO_KEY) ?? DEFAULT_MEMO_ID
export const rememberMemo = (id: string) => globalThis.localStorage?.setItem(LAST_MEMO_KEY, id)

/** 行が入っているメモ。指しているメモが無い行は、最初のメモに出す（行を見失わないため） */
export function memoIdOf(item: ShoppingItem, records: ShoppingMemo[]): string {
  return records.some((memo) => memo.id === item.memoId) ? item.memoId! : DEFAULT_MEMO_ID
}

/** 表示するメモの一覧。最初のメモは、記録が無くても中身があるか他に無ければ出す */
export function listMemos(records: ShoppingMemo[], items: ShoppingItem[]): ShoppingMemo[] {
  const needsDefault = !records.some((memo) => memo.id === DEFAULT_MEMO_ID)
    && (records.length === 0 || items.some((item) => memoIdOf(item, records) === DEFAULT_MEMO_ID))
  return [...records, ...(needsDefault ? [DEFAULT_MEMO] : [])]
    .sort((a, b) => Number(b.id === DEFAULT_MEMO_ID) - Number(a.id === DEFAULT_MEMO_ID)
      || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

const cleanName = (name: string) => name.trim().slice(0, MAX_MEMO_NAME_LENGTH)

export async function createMemo(name: string): Promise<string> {
  const id = `memo:${crypto.randomUUID()}`
  await db.transaction('rw', db.shoppingMemos, db.shoppingItems, async () => {
    // 今見えている最初のメモは、2つ目を作っても消えないように記録する
    const shown = listMemos(await db.shoppingMemos.toArray(), await db.shoppingItems.toArray())
    if (shown.some((memo) => memo.id === DEFAULT_MEMO_ID) && !await db.shoppingMemos.get(DEFAULT_MEMO_ID)) {
      await db.shoppingMemos.put({ ...DEFAULT_MEMO, createdAt: now(), updatedAt: now() })
    }
    await db.shoppingMemos.put({ id, name: cleanName(name) || '新しいメモ', createdAt: now(), updatedAt: now() })
  })
  void markDirtySinceBackup()
  return id
}

export async function renameMemo(id: string, name: string): Promise<void> {
  if (!cleanName(name)) return
  const current = await db.shoppingMemos.get(id)
  await db.shoppingMemos.put({ id, name: cleanName(name), createdAt: current?.createdAt ?? now(), updatedAt: now() })
  void markDirtySinceBackup()
}

/** メモと中の行を消す。所持枚数はそのまま */
export async function deleteMemo(id: string): Promise<void> {
  await db.transaction('rw', db.shoppingMemos, db.shoppingItems, async () => {
    const records = await db.shoppingMemos.toArray()
    await db.shoppingItems.filter((item) => memoIdOf(item, records) === id).delete()
    await db.shoppingMemos.delete(id)
  })
  void markDirtySinceBackup()
}

export async function setCardPrice(printingId: string, price: number | null): Promise<void> {
  if (price === null) await db.cardPrices.delete(printingId)
  else await db.cardPrices.put({ printingId, price: Math.min(MAX_PRICE, price) })
  void markDirtySinceBackup()
}

export async function setFreePrice(id: string, price: number | null): Promise<void> {
  await db.shoppingItems.update(id, { price: price === null ? undefined : Math.min(MAX_PRICE, price), updatedAt: now() })
  void markDirtySinceBackup()
}

/**
 * 行に出す単価と、書き換え先のイラスト。
 * どれでもよい行は、覚えている中で一番安いもの（無ければ通常イラストに入れる）
 */
export function cardPrice(card: Card | undefined, printingId: string | null | undefined, prices: Map<string, number>) {
  const printings = card?.printings ?? []
  const priceOf = (id: string) => prices.get(id)
    ?? (printings.find((p) => p.printingId === id)?.rarity === 'N' ? prices.get(NORMAL_PRICE_KEY) ?? NORMAL_RARITY_PRICE : null)
  if (printingId) return { printingId, price: priceOf(printingId) }
  const [cheapest] = printings
    .filter((p) => priceOf(p.printingId) !== null)
    .sort((a, b) => priceOf(a.printingId)! - priceOf(b.printingId)!)
  const target = cheapest ?? printings.find((p) => p.kind === 'normal') ?? printings[0]
  return { printingId: target?.printingId ?? null, price: target ? priceOf(target.printingId) : null }
}

/** これから買う分の合計と、金額が未入力の行の数 */
export function shoppingTotal(items: ShoppingItem[], cardsById: Map<string, Card>, prices: Map<string, number>) {
  let total = 0
  let missing = 0
  for (const item of items) {
    if (item.bought) continue
    const price = item.cardId ? cardPrice(cardsById.get(item.cardId), item.printingId, prices).price : item.price ?? null
    if (price === null) missing++
    else total += price * item.quantity
  }
  return { total, missing }
}

const now = () => new Date().toISOString()
const clampQuantity = (quantity: number) => Math.max(1, Math.min(99, Math.round(quantity)))

/** まだ買っていないカードの行。同じカード・同じイラストは1行にまとめる（null＝どれでもよい） */
export function cardRowId(cardId: string, printingId: string | null, memoId = DEFAULT_MEMO_ID): string {
  return `card:${memoId === DEFAULT_MEMO_ID ? '' : `${memoId}:`}${cardId}:${printingId ?? 'any'}`
}

/** 行に持たせるメモの番号（最初のメモは持たせない） */
const memoField = (memoId: string) => (memoId === DEFAULT_MEMO_ID ? {} : { memoId })

async function putCardRow(cardId: string, printingId: string | null, addQuantity: number, memoId = DEFAULT_MEMO_ID) {
  const id = cardRowId(cardId, printingId, memoId)
  const current = await db.shoppingItems.get(id)
  await db.shoppingItems.put({
    id, cardId, printingId, bought: false, ...memoField(memoId),
    quantity: clampQuantity((current?.quantity ?? 0) + addQuantity),
    createdAt: current?.createdAt ?? now(),
    updatedAt: now(),
  })
}

export async function addCardToShopping(cardId: string, printingId: string | null, quantity: number, memoId = DEFAULT_MEMO_ID): Promise<void> {
  await db.transaction('rw', db.shoppingItems, () => putCardRow(cardId, printingId, clampQuantity(quantity), memoId))
  void markDirtySinceBackup()
}

export async function addFreeItem(text: string, memoId = DEFAULT_MEMO_ID): Promise<void> {
  const trimmed = text.trim().slice(0, MAX_TEXT_LENGTH)
  if (!trimmed) return
  await db.shoppingItems.put({ id: `free:${crypto.randomUUID()}`, text: trimmed, quantity: 1, bought: false, ...memoField(memoId), createdAt: now(), updatedAt: now() })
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
    await putCardRow(cardId, printingId, item.quantity, item.memoId)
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
      quantity: bought, boughtPrintingId: printingId, added: nextOwned - owned, ...memoField(item.memoId ?? DEFAULT_MEMO_ID),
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
    await putCardRow(item.cardId, item.printingId ?? null, item.quantity, item.memoId)
  })
  void markDirtySinceBackup()
}

export async function removeItem(id: string): Promise<void> {
  await db.shoppingItems.delete(id)
  void markDirtySinceBackup()
}

/** 購入済みの行を片付ける。所持枚数はそのまま */
export async function clearBoughtItems(memoId = DEFAULT_MEMO_ID): Promise<void> {
  await db.transaction('rw', db.shoppingMemos, db.shoppingItems, async () => {
    const records = await db.shoppingMemos.toArray()
    await db.shoppingItems.filter((item) => item.bought && memoIdOf(item, records) === memoId).delete()
  })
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
 * デッキの不足分を選んだメモに足し、増えた枚数を返す。
 * そのメモにある分は数えるので、何度押しても二重にならない。ほかのメモの分は数えない
 */
export async function addDeckShortfall(shortfall: { cardId: string; count: number }[], memoId = DEFAULT_MEMO_ID): Promise<number> {
  let added = 0
  await db.transaction('rw', db.shoppingMemos, db.shoppingItems, async () => {
    const records = await db.shoppingMemos.toArray()
    const items = (await db.shoppingItems.toArray()).filter((item) => memoIdOf(item, records) === memoId)
    for (const { cardId, count } of shortfall) {
      const listed = items
        .filter((item) => item.cardId === cardId && !item.bought)
        .reduce((sum, item) => sum + item.quantity, 0)
      if (count <= listed) continue
      await putCardRow(cardId, null, count - listed, memoId)
      added += count - listed
    }
  })
  if (added) void markDirtySinceBackup()
  return added
}
