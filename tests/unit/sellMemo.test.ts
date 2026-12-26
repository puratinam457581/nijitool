import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import {
  addSellCard, bestOffer, bestTotal, checkedLabel, removeSellItems, removeShop, sellItem, sellItemId, setOffer,
  shopTotals, splitSellRows, unsellItem,
} from '../../src/lib/sellMemo'

const rows = async () => splitSellRows(await db.sellRows.toArray())
const owned = async (id: string) => (await db.ownedCounts.get(id))?.count ?? 0

beforeEach(async () => {
  await db.sellRows.clear()
  await db.ownedCounts.clear()
})

describe('買取メモ', () => {
  it('一番高いお店と、お店ごとの合計を出す', async () => {
    await addSellCard('A', 'A', 2)
    await addSellCard('B', 'B', 1)
    await setOffer('A', 'あ店', 300)
    await setOffer('A', 'い店', 500)
    await setOffer('B', 'あ店', 1000)
    await setOffer('A', 'い店', 450)
    const { selling, offers, shops } = await rows()
    expect(shops).toEqual(['あ店', 'い店'])
    expect(bestOffer(offers, 'A')?.price).toBe(450)
    expect(bestTotal(selling, offers)).toEqual({ total: 1900, missing: 0 })
    expect(shopTotals(selling, offers)).toEqual([{ shop: 'あ店', total: 1600, missing: 0 }, { shop: 'い店', total: 900, missing: 1 }])
  })

  it('一部を売ると残りが残り、所持枚数を引く。外すと戻る', async () => {
    await db.ownedCounts.put({ printingId: 'A', count: 4 })
    await addSellCard('A', 'A', 3)
    await setOffer('A', 'あ店', 300)
    await sellItem(sellItemId('A'), 2)
    expect(await owned('A')).toBe(2)
    expect((await rows()).selling.map((item) => item.quantity)).toEqual([1])
    await unsellItem((await rows()).sold[0].id)
    expect(await owned('A')).toBe(4)
    expect((await rows()).selling.map((item) => item.quantity)).toEqual([3])
  })

  it('所持枚数より多く売っても0より下げず、戻すときは引いた分だけ戻す', async () => {
    await db.ownedCounts.put({ printingId: 'A', count: 1 })
    await addSellCard('A', 'A', 3)
    await sellItem(sellItemId('A'), 3)
    expect(await owned('A')).toBe(0)
    await unsellItem((await rows()).sold[0].id)
    expect(await owned('A')).toBe(1)
  })

  it('カードを外すと金額は消え、お店の名前は残る。お店を消すと金額も消える', async () => {
    await addSellCard('A', 'A', 1)
    await setOffer('A', 'あ店', 300)
    await removeSellItems([sellItemId('A')])
    expect(await rows()).toMatchObject({ offers: [], shops: ['あ店'] })
    await removeShop('あ店')
    expect((await rows()).shops).toEqual([])
  })

  it('調べた日は、今日・○日前で出す', () => {
    const today = new Date(2026, 11, 27, 9)
    expect(checkedLabel(new Date(2026, 11, 27, 1).toISOString(), today)).toBe('今日')
    expect(checkedLabel(new Date(2026, 11, 24, 23).toISOString(), today)).toBe('3日前')
  })
})
