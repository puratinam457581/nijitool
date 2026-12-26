import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import { mergeShopping } from '../../src/lib/listSync'
import {
  addCardToShopping, addDeckShortfall, buyItem, cardRowId, clearBoughtItems, deckShortfall, unbuyItem,
} from '../../src/lib/shoppingList'
import type { Card } from '../../src/types/card'

const card = (id: string) => ({ id, printings: [{ printingId: id }, { printingId: `${id}-P` }] }) as unknown as Card
const owned = async (id: string) => (await db.ownedCounts.get(id))?.count ?? 0
const items = () => db.shoppingItems.toArray()

beforeEach(async () => {
  await db.shoppingItems.clear()
  await db.ownedCounts.clear()
})

describe('買い物メモ', () => {
  it('同じカード・同じイラストは1行にまとめる', async () => {
    await addCardToShopping('A', null, 1)
    await addCardToShopping('A', null, 2)
    await addCardToShopping('A', 'A-P', 1)
    expect((await items()).map((i) => [i.printingId, i.quantity]).sort()).toEqual([[null, 3], ['A-P', 1]])
  })

  it('一部だけ買うと残りが残り、所持枚数に足す。外すと戻る', async () => {
    await db.ownedCounts.put({ printingId: 'A-P', count: 1 })
    await addCardToShopping('A', null, 4)
    await buyItem(cardRowId('A', null), 2, 'A-P')
    expect(await owned('A-P')).toBe(3)
    const done = (await items()).find((i) => i.bought)!
    expect((await items()).find((i) => !i.bought)?.quantity).toBe(2)
    await unbuyItem(done.id)
    expect(await owned('A-P')).toBe(1)
    expect((await items()).map((i) => [i.bought, i.quantity])).toEqual([[false, 4]])
  })

  it('購入済みを消しても所持枚数はそのまま', async () => {
    await addCardToShopping('A', 'A', 1)
    await buyItem(cardRowId('A', 'A'), 1)
    await clearBoughtItems()
    expect([await owned('A'), (await items()).length]).toEqual([1, 0])
  })

  it('どれでもよい行は、買ったイラストが無いと購入済みにしない', async () => {
    await addCardToShopping('A', null, 1)
    await buyItem(cardRowId('A', null), 1)
    expect((await items()).map((i) => i.bought)).toEqual([false])
  })

  it('デッキの不足分はイラスト違いも数え、何度足しても二重にならない', async () => {
    const cardsById = new Map(['CH', 'A', 'B'].map((id) => [id, card(id)]))
    const shortfall = deckShortfall(
      [{ cardId: 'A', printingId: 'A', count: 4 }, { cardId: 'B', printingId: 'B', count: 2 }],
      'CH', cardsById, new Map([['A-P', 1], ['B', 2]]),
    )
    expect(shortfall).toEqual([{ cardId: 'CH', count: 1 }, { cardId: 'A', count: 3 }])
    await addCardToShopping('A', 'A-P', 1)
    expect(await addDeckShortfall(shortfall)).toBe(3)
    expect(await addDeckShortfall(shortfall)).toBe(0)
  })
})

describe('mergeShopping', () => {
  const item = (id: string, quantity: number, updatedAt = '2026-01-01') =>
    ({ id, quantity, bought: false, createdAt: '2026-01-01', updatedAt })

  it('追加と削除の両方を取り込み、両方が変えた行は新しい方にする', () => {
    const base = [item('a', 1), item('b', 1), item('c', 1)]
    const local = [item('a', 2, '2026-01-02'), item('b', 1), item('d', 1)]
    const remote = [item('a', 3, '2026-01-03'), item('c', 1)]
    expect(mergeShopping(base, local, remote)).toEqual([item('a', 3, '2026-01-03'), item('d', 1)])
  })

  it('片方で消した行を、もう片方で変えていたら残す', () => {
    const base = [item('a', 1)]
    expect(mergeShopping(base, [], [item('a', 2, '2026-01-02')])).toEqual([item('a', 2, '2026-01-02')])
  })
})
