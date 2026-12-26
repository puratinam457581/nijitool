import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../src/lib/db'
import { syncDecks } from '../../src/lib/deckSync'
import { startDeckSync } from '../../src/lib/deckSyncController'
import { saveDeck } from '../../src/lib/decks'
import type { Deck } from '../../src/types/deck'

const owner = '123'
const deck = (id: string): Deck => ({
  id, name: id, memo: '', channelId: null, cards: [],
  createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z',
})

function connect(initial: Deck[], onWrite?: () => Promise<Response | undefined>) {
  let decks = initial
  let revision = 1
  const api = vi.fn(async (url: string, options: RequestInit) => {
    if (url.includes('kind=favorites')) return Response.json({ owner, revision: 0, favorites: [] })
    if (url.includes('kind=owned')) return Response.json({ owner, revision: 0, owned: [] })
    if (url.includes('kind=shopping')) return Response.json({ owner, revision: 0, shopping: [] })
    if (url.includes('kind=memos')) return Response.json({ owner, revision: 0, memos: [] })
    if (url.includes('kind=prices')) return Response.json({ owner, revision: 0, prices: [] })
    if (url.includes('kind=sell')) return Response.json({ owner, revision: 0, sell: [] })
    if (options.method !== 'PUT') return Response.json(url.endsWith(`?knownRevision=${revision}`)
      ? { owner, revision, unchanged: true }
      : { owner, revision, decks })
    const update = JSON.parse(String(options.body))
    expect(update.revision).toBe(revision)
    const override = await onWrite?.()
    if (override) return override
    decks = update.decks
    return Response.json({ revision: ++revision })
  })
  vi.stubGlobal('fetch', api)
  return { api, remote: () => decks, remoteEdit: (next: Deck[]) => { decks = next; revision++ } }
}

beforeEach(async () => {
  await db.decks.clear()
  await db.deckSync.clear()
})

afterEach(() => vi.unstubAllGlobals())

it('初回ログインでは旧手動同期の記録から削除を推測せず、端末とクラウドを統合する', async () => {
  const local = deck('pc')
  const remote = deck('phone')
  await db.decks.put(local)
  await db.deckSync.put({ id: 'main', decks: [local, remote] })
  const cloud = connect([remote])

  await expect(syncDecks()).resolves.toMatchObject({ count: 2 })
  expect(await db.decks.toArray()).toEqual([local, remote])
  expect(cloud.remote()).toEqual([local, remote])
})

it('同期済みの削除と別端末の追加を取り込み、更新がないときはクラウドに書き込まない', async () => {
  const old = deck('old')
  const added = deck('new')
  const cloud = connect([old])
  await syncDecks()
  cloud.remoteEdit([added])
  await syncDecks()
  await syncDecks()

  expect(await db.decks.toArray()).toEqual([added])
  expect(cloud.api.mock.calls.every(([, options]) => options.method !== 'PUT')).toBe(true)
  expect(cloud.api.mock.lastCall?.[0]).toContain('?knownRevision=2')
})

it('同期中に保存した変更を保持し、次の同期でクラウドへ送る', async () => {
  const initial = deck('first')
  const later = deck('later')
  let wrote = false
  const cloud = connect([], async () => {
    if (!wrote) await db.decks.put(later)
    wrote = true
    return undefined
  })
  await db.decks.put(initial)
  await expect(syncDecks()).resolves.toMatchObject({ pending: true })
  expect(await db.decks.toArray()).toEqual([initial, later])
  await syncDecks()
  expect(cloud.remote()).toEqual([initial, later])
})

it('別端末との保存競合は読み取り直して再試行する', async () => {
  const pc = deck('pc')
  const phone = deck('phone')
  await db.decks.put(pc)
  let first = true
  const cloud = connect([], async () => {
    if (!first) return undefined
    first = false
    cloud.remoteEdit([phone])
    return new Response(null, { status: 409 })
  })
  await expect(syncDecks()).resolves.toMatchObject({ count: 2 })
  expect(cloud.remote()).toEqual([pc, phone])
})

it('開いた後に別端末で編集された場合は、編集中の内容を別のデッキに保存する', async () => {
  const initial = deck('deck')
  const remote = { ...initial, name: 'スマホで保存' }
  await db.decks.put(remote)
  const saved = await saveDeck({ ...initial, name: 'PCで保存' }, initial)
  expect(saved.id).not.toBe(initial.id)
  expect(saved.name).toBe('PCで保存（端末の変更）')
  expect(await db.decks.get(initial.id)).toEqual(remote)
})

it('ページを開いてから保存したデッキを自動送信し、フォーカス復帰で他端末の追加を取り込む', async () => {
  const windowEvents = new EventTarget()
  vi.stubGlobal('window', windowEvents)
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  vi.stubGlobal('navigator', { onLine: true })
  const cloud = connect([deck('from-cloud')])
  const stop = startDeckSync()
  try {
    await vi.waitFor(async () => expect(await db.decks.get('from-cloud')).toBeDefined(), { timeout: 3000 })
    await db.decks.put(deck('saved-locally'))
    await vi.waitFor(() => expect(cloud.remote().map(item => item.id)).toContain('saved-locally'), { timeout: 3000 })
    cloud.remoteEdit([...cloud.remote(), deck('from-phone')])
    windowEvents.dispatchEvent(new Event('focus'))
    await vi.waitFor(async () => expect(await db.decks.get('from-phone')).toBeDefined(), { timeout: 3000 })
  } finally {
    stop()
  }
}, 15_000)
