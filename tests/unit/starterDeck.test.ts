import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/lib/db'
import { changeStarterBoxes, isStarterDeck, starterContents } from '../../src/lib/starterDeck'
import type { Card } from '../../src/types/card'

function card(id: string, type: Card['type'], rarity: string, product = 'SD90', kira = rarity === 'SDR'): Card {
  return {
    id, type, products: [product],
    printings: [{ printingId: id, rarity, image: id }, ...(kira || rarity !== 'SDR' ? [{ printingId: `${id}-S1`, kind: 'special', rarity: rarity === 'SDR' ? 'SDR★★' : `${rarity}★`, image: id }] : [])],
  } as unknown as Card
}

// 架空の箱：SDR 5種類×（通常版＋★版）、そのほか10種類×4枚、チャンネル1枚
const cards = [
  card('C', 'channel', 'CH'),
  ...Array.from({ length: 5 }, (_, i) => card(`R${i}`, 'liver', 'SDR')),
  ...Array.from({ length: 10 }, (_, i) => card(`N${i}`, 'liver', 'N')),
  card('COLOR', 'color', 'N'),
  card('OTHER', 'liver', 'N', 'BP90'),
]

describe('starterContents', () => {
  it('SDRは通常版と★版を1枚ずつ、ほかは通常版4枚、チャンネル1枚', () => {
    const contents = starterContents(cards, 'SD90')
    expect(contents).toMatchObject({ main: 50, channel: 1, sdrKinds: 5, fourKinds: 10, missingKira: 0, complete: true })
    expect(contents.entries.map((entry) => entry.printingId).some((id) => id.startsWith('N') && id.endsWith('-S1'))).toBe(false)
    expect(contents.entries.find((entry) => entry.cardId === 'COLOR')).toBeUndefined()
  })

  it('★版が無いときは、まとめて登録できない', () => {
    const missing = cards.map((c) => (c.id === 'R0' ? card('R0', 'liver', 'SDR', 'SD90', false) : c))
    expect(starterContents(missing, 'SD90')).toMatchObject({ main: 49, missingKira: 1, complete: false })
  })

  it('50枚にならないときは complete が false', () => {
    expect(starterContents(cards.slice(0, 5), 'SD90').complete).toBe(false)
  })

  it('SDで始まる商品だけがスターターデッキ', () => {
    expect([isStarterDeck('SD05'), isStarterDeck('BP01')]).toEqual([true, false])
  })
})

describe('changeStarterBoxes', () => {
  const count = async (id: string) => (await db.ownedCounts.get(id))?.count ?? 0
  const contents = starterContents(cards, 'SD90')

  beforeEach(async () => {
    await db.ownedCounts.clear()
  })

  it('1箱分を今の枚数に足し、引くと元に戻る', async () => {
    await db.ownedCounts.put({ printingId: 'N0', count: 1 })
    await changeStarterBoxes('SD90', contents, 1)
    expect([await count('N0'), await count('R0'), await count('R0-S1'), await count('C'), await count('set:SD90')]).toEqual([5, 1, 1, 1, 1])
    await changeStarterBoxes('SD90', contents, -1)
    expect([await count('N0'), await count('R0'), await count('set:SD90')]).toEqual([1, 0, 0])
  })

  it('購入数が0のときは引かない', async () => {
    await db.ownedCounts.put({ printingId: 'N0', count: 3 })
    await changeStarterBoxes('SD90', contents, -1)
    expect(await count('N0')).toBe(3)
  })
})
