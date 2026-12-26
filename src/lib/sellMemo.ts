// 買取メモ（売りたいカードと、お店ごとの買取金額）。金額は手で入力し、お店の名前は覚えて候補に出す
import { db, type SellRow } from './db'
import { clampOwnedCount } from './ownedCounts'
import { markDirtySinceBackup } from './settings'

export const MAX_SHOP_NAME_LENGTH = 30

const now = () => new Date().toISOString()
const clampQuantity = (quantity: number) => Math.max(1, Math.min(99, Math.round(quantity)))
const cleanShop = (name: string) => name.trim().slice(0, MAX_SHOP_NAME_LENGTH)

export type SellItem = Extract<SellRow, { type: 'item' }>
export type SellOffer = Extract<SellRow, { type: 'offer' }>

/** 売る前の行は、イラストごとに1つ */
export const sellItemId = (printingId: string) => `item:${printingId}`
const offerId = (printingId: string, shop: string) => `offer:${printingId}:${shop}`

export function splitSellRows(rows: SellRow[]) {
  const items = rows.filter((row): row is SellItem => row.type === 'item')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  return {
    selling: items.filter((item) => !item.sold),
    sold: items.filter((item) => item.sold),
    offers: rows.filter((row): row is SellOffer => row.type === 'offer'),
    shops: rows.flatMap((row) => (row.type === 'shop' ? [row.name] : [])).sort((a, b) => a.localeCompare(b, 'ja')),
  }
}

/** そのイラストの買取金額を、高い順に */
export function offersOf(offers: SellOffer[], printingId: string): SellOffer[] {
  return offers.filter((offer) => offer.printingId === printingId)
    .sort((a, b) => b.price - a.price || a.shop.localeCompare(b.shop, 'ja'))
}

/** 一番高い金額のお店（同じ金額なら複数） */
export function bestOffer(offers: SellOffer[], printingId: string) {
  const sorted = offersOf(offers, printingId)
  if (sorted.length === 0) return null
  return { price: sorted[0].price, tied: sorted.filter((offer) => offer.price === sorted[0].price) }
}

/** 全部を一番高いお店に売った場合の合計と、金額がまだ無いカードの数 */
export function bestTotal(items: SellItem[], offers: SellOffer[]) {
  let total = 0
  let missing = 0
  for (const item of items) {
    const best = bestOffer(offers, item.printingId)
    if (best) total += best.price * item.quantity
    else missing++
  }
  return { total, missing }
}

/** 1つのお店にまとめて売った場合の合計（高い順）。missing はそのお店の金額が無いカードの数 */
export function shopTotals(items: SellItem[], offers: SellOffer[]) {
  const totals = new Map<string, { shop: string; total: number; priced: number }>()
  for (const item of items) {
    for (const offer of offersOf(offers, item.printingId)) {
      const current = totals.get(offer.shop) ?? { shop: offer.shop, total: 0, priced: 0 }
      totals.set(offer.shop, { shop: offer.shop, total: current.total + offer.price * item.quantity, priced: current.priced + 1 })
    }
  }
  return [...totals.values()]
    .map(({ shop, total, priced }) => ({ shop, total, missing: items.length - priced }))
    .sort((a, b) => b.total - a.total || a.shop.localeCompare(b.shop, 'ja'))
}

/** 調べた日の表示（今日・○日前） */
export function checkedLabel(checkedAt: string, today: Date = new Date()): string {
  const date = new Date(checkedAt)
  const day = (value: Date) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())
  const days = Math.round((day(today) - day(date)) / 86_400_000)
  if (days <= 0) return '今日'
  return days <= 30 ? `${days}日前` : date.toLocaleDateString('ja-JP')
}

async function putSellItem(cardId: string, printingId: string, addQuantity: number) {
  const id = sellItemId(printingId)
  const current = (await db.sellRows.get(id)) as SellItem | undefined
  await db.sellRows.put({
    id, type: 'item', cardId, printingId, sold: false,
    quantity: clampQuantity((current?.quantity ?? 0) + addQuantity),
    createdAt: current?.createdAt ?? now(),
    updatedAt: now(),
  })
}

export async function addSellCard(cardId: string, printingId: string, quantity: number): Promise<void> {
  await db.transaction('rw', db.sellRows, () => putSellItem(cardId, printingId, clampQuantity(quantity)))
  void markDirtySinceBackup()
}

export async function setSellQuantity(id: string, quantity: number): Promise<void> {
  const item = await db.sellRows.get(id)
  if (item?.type === 'item') await db.sellRows.put({ ...item, quantity: clampQuantity(quantity), updatedAt: now() })
  void markDirtySinceBackup()
}

/** 金額を入れる（同じお店は上書き）。お店の名前は覚える */
export async function setOffer(printingId: string, shop: string, price: number): Promise<void> {
  const name = cleanShop(shop)
  if (!name) return
  await db.transaction('rw', db.sellRows, async () => {
    await db.sellRows.put({ id: offerId(printingId, name), type: 'offer', printingId, shop: name, price, checkedAt: now(), updatedAt: now() })
    await db.sellRows.put({ id: `shop:${name}`, type: 'shop', name, updatedAt: now() })
  })
  void markDirtySinceBackup()
}

export async function removeOffer(id: string): Promise<void> {
  await db.sellRows.delete(id)
  void markDirtySinceBackup()
}

/** 覚えたお店を消す。そのお店の金額も消える */
export async function removeShop(name: string): Promise<void> {
  await db.sellRows.filter((row) => (row.type === 'shop' && row.name === name) || (row.type === 'offer' && row.shop === name)).delete()
  void markDirtySinceBackup()
}

/** どの行にも使われなくなったイラストの金額は残さない */
async function dropUnusedOffers() {
  const rows = await db.sellRows.toArray()
  const used = new Set(rows.flatMap((row) => (row.type === 'item' ? [row.printingId] : [])))
  await db.sellRows.bulkDelete(rows.filter((row) => row.type === 'offer' && !used.has(row.printingId)).map((row) => row.id))
}

export async function removeSellItems(ids: string[]): Promise<void> {
  await db.transaction('rw', db.sellRows, async () => {
    await db.sellRows.bulkDelete(ids)
    await dropUnusedOffers()
  })
  void markDirtySinceBackup()
}

/** 売却済みにする。売った枚数を所持枚数から引き、残りは一覧に残す */
export async function sellItem(id: string, count: number): Promise<void> {
  await db.transaction('rw', db.sellRows, db.ownedCounts, async () => {
    const item = (await db.sellRows.get(id)) as SellItem | undefined
    if (!item || item.sold) return
    const sold = Math.min(item.quantity, clampQuantity(count))
    const owned = (await db.ownedCounts.get(item.printingId))?.count ?? 0
    const nextOwned = clampOwnedCount(owned - sold)
    await db.ownedCounts.put({ printingId: item.printingId, count: nextOwned })
    if (sold === item.quantity) await db.sellRows.delete(id)
    else await db.sellRows.put({ ...item, quantity: item.quantity - sold, updatedAt: now() })
    await db.sellRows.put({
      ...item, id: `sold:${crypto.randomUUID()}`, sold: true, quantity: sold, removed: owned - nextOwned, updatedAt: now(),
    })
  })
  void markDirtySinceBackup()
}

/** 売却済みを外す。引いた分の所持枚数を戻し、売る一覧に戻す */
export async function unsellItem(id: string): Promise<void> {
  await db.transaction('rw', db.sellRows, db.ownedCounts, async () => {
    const item = (await db.sellRows.get(id)) as SellItem | undefined
    if (!item?.sold) return
    if (item.removed) {
      const owned = (await db.ownedCounts.get(item.printingId))?.count ?? 0
      await db.ownedCounts.put({ printingId: item.printingId, count: clampOwnedCount(owned + item.removed) })
    }
    await db.sellRows.delete(id)
    await putSellItem(item.cardId, item.printingId, item.quantity)
  })
  void markDirtySinceBackup()
}
