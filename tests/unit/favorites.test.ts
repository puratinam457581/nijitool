import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../src/lib/db'
import { mergeDecks } from '../../src/lib/deckSync'
import { duplicateDeck, saveDeck, sortDecks } from '../../src/lib/decks'
import { setCardFavorite, setDeckFavorite } from '../../src/lib/favorites'
import { mergeFavorites, mergeOwned, syncFavorites, syncOwned, syncShopping } from '../../src/lib/listSync'
import { addFreeItem } from '../../src/lib/shoppingList'
import { DEFAULT_FILTER_STATE, matchesFilter } from '../../src/lib/filter'
import { onRequest } from '../../functions/api/decks.js'
import type { Card } from '../../src/types/card'
import type { Deck } from '../../src/types/deck'

const deck = (id: string, patch: Partial<Deck> = {}): Deck => ({
  id, name: id, memo: '', channelId: null, cards: [],
  createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z', ...patch,
})

beforeEach(async () => {
  await db.decks.clear()
  await db.cardFavorites.clear()
  await db.favoriteSync.clear()
  await db.ownedCounts.clear()
  await db.ownedSync.clear()
})
afterEach(() => vi.unstubAllGlobals())

/** 本物の同期の処理（functions/api/decks.js）に、データベースの代役をつなぐ */
function fakeCloud() {
  const rows = new Map<string, { revision: number; data: string }>()
  const env = {
    GOOGLE_OWNER_SUB: '123', GOOGLE_CLIENT_ID: 'client',
    DB: { prepare: (sql: string) => ({ bind: (...args: unknown[]) => ({
      first: async () => sql.includes('deck_sync_sessions') ? {} : rows.get(args[0] as string),
      run: async () => {
        if (sql.startsWith('INSERT OR IGNORE')) rows.set(args[0] as string, { revision: 1, data: args[1] as string })
        else rows.set(args[1] as string, { revision: (args[2] as number) + 1, data: args[0] as string })
        return { meta: { changes: 1 } }
      },
    }) }) },
  }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    headers.set('Cookie', '__Host-nijitool-session=' + 'a'.repeat(36) + '-' + 'b'.repeat(36))
    headers.set('Origin', 'https://example.test')
    // Request は Cookie などを付けられない環境があるため、必要な形だけを渡す
    const request = { method: init.method ?? 'GET', url: new URL(url, 'https://example.test').href, headers, json: async () => JSON.parse(String(init.body)) }
    return onRequest({ request, env })
  })
  return rows
}

describe('デッキのお気に入り', () => {
  it('お気に入りを常に上にし、それぞれの中は選んだ並び順にする', () => {
    const decks = [deck('c'), deck('b', { favorite: true }), deck('a'), deck('d', { favorite: true })]
    expect(sortDecks(decks, 'name').map((d) => d.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('付け外ししても更新日時は変わらず、複製には引き継がない', async () => {
    await db.decks.put(deck('a'))
    await setDeckFavorite('a', true)
    const saved = (await db.decks.get('a'))!
    expect(saved).toEqual(deck('a', { favorite: true }))
    expect((await duplicateDeck(saved)).favorite).toBeUndefined()
    await setDeckFavorite('a', false)
    expect(await db.decks.get('a')).toEqual(deck('a'))
  })

  it('編集中にお気に入りだけが変わっても、別のデッキを作らない', async () => {
    const editing = deck('a')
    await db.decks.put(deck('a', { favorite: true }))
    const saved = await saveDeck({ ...editing, name: '改名' }, editing)
    expect(saved).toMatchObject({ id: 'a', name: '改名', favorite: true })
  })

  it('片方で中身を編集し、もう片方でお気に入りを付けた場合は、1つにまとめる', () => {
    const base = [deck('a')]
    const { merged, conflicts } = mergeDecks(base, [deck('a', { name: '編集' })], [deck('a', { favorite: true })])
    expect(merged).toEqual([deck('a', { name: '編集', favorite: true })])
    expect(conflicts).toBe(0)
  })
})

describe('カードのお気に入り', () => {
  const card = {
    id: 'A', type: 'liver', classes: [], colors: [], tags: [], keywords: [], products: [], limited: null, irisOne: false,
    printings: [{ printingId: 'A-C', image: 'a' }, { printingId: 'A-P', image: 'p' }],
  } as unknown as Card

  it('どれか1つのイラストがお気に入りなら「お気に入りのみ」に残る', () => {
    const filter = { ...DEFAULT_FILTER_STATE, favoriteOnly: true }
    expect(matchesFilter(card, filter, new Map(), new Set(['A-P']))).toBe(true)
    expect(matchesFilter(card, filter, new Map(), new Set(['B-C']))).toBe(false)
  })

  it('両方の端末の「付けた」「外した」を取り込む', () => {
    expect(mergeFavorites(['x', 'y'], ['x', 'y', 'pc'], ['y', 'phone'])).toEqual(['pc', 'phone', 'y'])
  })

  it('本物の同期の処理を通して、デッキと混ざらずに別の端末へ届く', async () => {
    const rows = fakeCloud()

    await setCardFavorite('A-P', true)
    await syncFavorites()
    expect([...rows.keys()]).toEqual(['123:favorites'])

    // 別の端末を想定して、端末内を空にする
    await db.cardFavorites.clear()
    await db.favoriteSync.clear()
    await syncFavorites()
    expect(await db.cardFavorites.toArray()).toEqual([{ printingId: 'A-P' }])

    await setCardFavorite('A-P', false)
    await syncFavorites()
    expect(rows.get('123:favorites')).toEqual({ revision: 2, data: '[]' })
  })
})

describe('所持枚数の同期', () => {
  it('両方が変えた場合は多い方、片方だけならその内容にする（0枚にした変更も伝わる）', () => {
    // 最初の同期（前回の内容なし）
    expect(mergeOwned([], [['a', 1], ['pc', 2]], [['a', 3]])).toEqual([['a', 3], ['pc', 2]])
    // 2回目以降
    expect(mergeOwned([['a', 3], ['b', 2]], [['a', 1], ['b', 2]], [['a', 3]])).toEqual([['a', 1]])
    expect(mergeOwned([['a', 2]], [['a', 4]], [['a', 3]])).toEqual([['a', 4]])
  })

  it('0枚は送らず、別の端末へ届き、変化がなければ中身を受け取り直さない', async () => {
    const rows = fakeCloud()
    await db.ownedCounts.bulkPut([{ printingId: 'A-C', count: 3 }, { printingId: 'A-P', count: 0 }])
    await syncOwned()
    expect(rows.get('123:owned')).toEqual({ revision: 1, data: '[["A-C",3]]' })

    await db.ownedCounts.clear()
    await db.ownedSync.clear()
    await syncOwned()
    expect(await db.ownedCounts.toArray()).toEqual([{ printingId: 'A-C', count: 3 }])

    const spy = vi.fn(globalThis.fetch)
    vi.stubGlobal('fetch', spy)
    await syncOwned()
    expect(spy.mock.calls.map(([url]) => String(url))).toEqual([expect.stringContaining('knownRevision=1')])

    await db.ownedCounts.put({ printingId: 'A-C', count: 0 })
    await syncOwned()
    expect(rows.get('123:owned')).toEqual({ revision: 2, data: '[]' })
  })

  it('範囲外の枚数は受け付けない', async () => {
    fakeCloud()
    const response = await fetch('/api/decks?kind=owned', { method: 'PUT', body: JSON.stringify({ revision: 0, owned: [['A-C', 100]] }) })
    expect(response.status).toBe(400)
  })
})

describe('買い物メモの同期', () => {
  it('本物の同期の処理を通して別の端末へ届き、消した行も伝わる', async () => {
    const rows = fakeCloud()
    await db.shoppingItems.clear()
    await db.shoppingSync.clear()
    await addFreeItem('スリーブ')
    await syncShopping()
    expect(rows.get('123:shopping')?.revision).toBe(1)

    await db.shoppingItems.clear()
    await db.shoppingSync.clear()
    await syncShopping()
    expect((await db.shoppingItems.toArray()).map((item) => item.text)).toEqual(['スリーブ'])

    await db.shoppingItems.clear()
    await syncShopping()
    expect(rows.get('123:shopping')).toEqual({ revision: 2, data: '[]' })
  })
})
