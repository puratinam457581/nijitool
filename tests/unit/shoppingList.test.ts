import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import { mergePrices, mergeShopping } from '../../src/lib/listSync'
import {
  addCardToShopping, addDeckShortfall, addFreeItem, buyItem, cardPrice, cardRowId, clearBoughtItems, createMemo, DEFAULT_MEMO_ID,
  deckShortfall, deleteMemo, listMemos, memoIdOf, setCardPrice, setFreePrice, shoppingTotal, unbuyItem,
} from '../../src/lib/shoppingList'
import type { Card } from '../../src/types/card'

const card = (id: string) => ({ id, printings: [{ printingId: id }, { printingId: `${id}-P` }] }) as unknown as Card
const owned = async (id: string) => (await db.ownedCounts.get(id))?.count ?? 0
const items = () => db.shoppingItems.toArray()

beforeEach(async () => {
  await db.shoppingItems.clear()
  await db.ownedCounts.clear()
  await db.shoppingMemos.clear()
  await db.cardPrices.clear()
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

describe('複数のメモと金額', () => {
  const memos = async () => listMemos(await db.shoppingMemos.toArray(), await items())
  const prices = async () => new Map((await db.cardPrices.toArray()).map((row) => [row.printingId, row.price]))

  it('2つ目を作っても最初のメモは残り、消すと中の行だけが消える', async () => {
    expect((await memos()).map((m) => m.name)).toEqual(['買い物メモ'])
    const id = await createMemo('デッキ用')
    expect((await memos()).map((m) => m.name)).toEqual(['買い物メモ', 'デッキ用'])
    await addCardToShopping('A', null, 1)
    await addCardToShopping('A', null, 2, id)
    expect((await items()).length).toBe(2)
    await deleteMemo(id)
    expect((await items()).map((i) => i.quantity)).toEqual([1])
    expect((await memos()).map((m) => m.id)).toEqual([DEFAULT_MEMO_ID])
  })

  it('指しているメモが無い行は、最初のメモに出す', async () => {
    await addFreeItem('迷子', 'memo:gone')
    expect(memoIdOf((await items())[0], [])).toBe(DEFAULT_MEMO_ID)
  })

  it('不足分はメモごとに数え、購入して外しても同じメモに戻る', async () => {
    const id = await createMemo('デッキ2')
    await addDeckShortfall([{ cardId: 'A', count: 4 }])
    expect(await addDeckShortfall([{ cardId: 'A', count: 4 }], id)).toBe(4)
    await buyItem(cardRowId('A', null, id), 4, 'A')
    await unbuyItem((await items()).find((i) => i.bought)!.id)
    expect((await items()).find((i) => i.memoId === id)?.quantity).toBe(4)
  })

  it('どれでもよい行は一番安い単価を使い、合計はこれから買う分だけ', async () => {
    const cardsById = new Map([['A', card('A')]])
    expect(cardPrice(cardsById.get('A'), null, await prices())).toEqual({ printingId: 'A', price: null })
    await setCardPrice('A-P', 800)
    await setCardPrice('A', 100)
    await addCardToShopping('A', null, 3)
    await addCardToShopping('A', 'A-P', 1)
    await addFreeItem('スリーブ')
    await addFreeItem('箱')
    const free = (await items()).find((i) => i.text === 'スリーブ')!
    await setFreePrice(free.id, 500)
    expect(shoppingTotal(await items(), cardsById, await prices())).toEqual({ total: 1600, missing: 1 })
    await buyItem(cardRowId('A', 'A-P'), 1)
    expect(shoppingTotal(await items(), cardsById, await prices())).toEqual({ total: 800, missing: 1 })
  })

  it('★の付かないNは、入力するまで50円。入力した値が優先', async () => {
    const n = { id: 'A', printings: [{ printingId: 'A', rarity: 'N' }, { printingId: 'A-P', rarity: 'N★' }] } as unknown as Card
    expect(cardPrice(n, 'A', await prices()).price).toBe(50)
    expect(cardPrice(n, 'A-P', await prices()).price).toBeNull()
    expect(cardPrice(n, null, await prices())).toEqual({ printingId: 'A', price: 50 })
    await setCardPrice('rarity:N', 30)
    expect(cardPrice(n, 'A', await prices()).price).toBe(30)
    await setCardPrice('A', 80)
    expect(cardPrice(n, 'A', await prices()).price).toBe(80)
  })

  it('単価の同期は、片方の変更を取り込み、消した側より入れた値を残す', () => {
    expect(mergePrices([['a', 100], ['b', 100]], [['b', 100]], [['a', 200], ['b', 300]])).toEqual([['a', 200], ['b', 300]])
  })
})
