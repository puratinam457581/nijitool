import { db } from './db'
import type { Deck } from '../types/deck'
import { markDirtySinceBackup } from './settings'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const content = (deck?: Deck) => deck && JSON.stringify({ ...deck, favorite: undefined })

/** 中身の統合とは別に、お気に入りの付け外しを反映する（片方の編集と重なっても別デッキを作らない） */
function withFavorite(deck: Deck, favorite: boolean): Deck {
  if (!!deck.favorite === favorite) return deck
  const next: Deck = { ...deck, favorite: true }
  if (!favorite) delete next.favorite
  return next
}

export function mergeDecks(base: Deck[], local: Deck[], remote: Deck[]) {
  const [previous, here, there] = [base, local, remote].map(list => new Map(list.map(deck => [deck.id, deck])))
  const merged: Deck[] = []
  let conflicts = 0
  for (const id of new Set([...here.keys(), ...there.keys()])) {
    const a = here.get(id)
    const b = there.get(id)
    const original = previous.get(id)
    const favorite = !!a?.favorite === !!b?.favorite ? !!a?.favorite : !original?.favorite
    if (content(a) === content(b) || content(a) === content(original)) {
      if (b) merged.push(a ? withFavorite(b, favorite) : b)
    } else if (content(b) === content(original)) {
      if (a) merged.push(b ? withFavorite(a, favorite) : a)
    } else {
      // 片側で削除しもう一方で編集した場合も編集内容を残す。
      conflicts++
      if (b) merged.push(b)
      if (a && b) {
        const copy = { ...a, id: crypto.randomUUID(), name: a.name + '（端末の変更）' }
        if (!remote.some(item => same({ ...item, id: copy.id }, copy))) merged.push(copy)
      } else if (a) merged.push(a)
    }
  }
  return { merged, conflicts }
}

function validDecks(value: unknown): value is Deck[] {
  if (!Array.isArray(value)) return false
  const ids = new Set<string>()
  for (const deck of value) {
    if (!deck || typeof deck.id !== 'string' || !deck.id || ids.has(deck.id)) return false
    ids.add(deck.id)
    if (typeof deck.name !== 'string' || typeof deck.updatedAt !== 'string' || typeof deck.createdAt !== 'string') return false
    if (!Array.isArray(deck.cards) || deck.cards.some((entry: Deck['cards'][number]) =>
      !entry || typeof entry.cardId !== 'string' || !Number.isInteger(entry.count) || entry.count < 1)) return false
  }
  return true
}

export const deckSyncUrl = import.meta.env.BASE_URL + 'api/decks'

async function syncOnce(sendRevision = true) {
  const known = sendRevision ? await db.deckSync.get('main') : undefined
  const url = known?.revision === undefined ? deckSyncUrl : `${deckSyncUrl}?knownRevision=${known.revision}`
  const response = await fetch(url, { cache: 'no-store' })
  if (response.status === 401) return null
  if (!response.ok) throw new Error('同期先に接続できません。')
  const remote = await response.json()
  if (remote.unchanged === true) {
    if (!sendRevision) throw new Error('同期データを確認できません。')
    if (!known || remote.owner !== known.owner || remote.revision !== known.revision) return syncOnce(false)
    remote.decks = known.decks
  }
  if (!validDecks(remote.decks) || !Number.isSafeInteger(remote.revision) || remote.revision < 0 || typeof remote.owner !== 'string' || !remote.owner) {
    throw new Error('同期データを確認できません。')
  }
  const [local, base] = await db.transaction('r', db.decks, db.deckSync, () =>
    Promise.all([db.decks.toArray(), db.deckSync.get('main')]))
  if (remote.unchanged && !same(known, base)) return 'retry' as const
  if (!validDecks(local)) throw new Error('端末のデッキを確認してください。')
  // 手動同期時代の記録からは削除を推測せず、初回は両方にあるデッキを集める。
  const previous = base && base.owner === remote.owner && base.revision !== undefined ? base : undefined
  if (previous?.revision !== undefined && remote.revision < previous.revision) throw new Error('同期先のデータが古いため、端末のデッキを保持しています。')
  const { merged, conflicts } = mergeDecks(previous?.decks ?? [], local, remote.decks)
  const cloudById = new Map<string, Deck>(remote.decks.map((deck: Deck) => [deck.id, deck]))
  let revision = remote.revision
  if (merged.length !== cloudById.size || merged.some(deck => !same(deck, cloudById.get(deck.id)))) {
    const saved = await fetch(deckSyncUrl, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision, decks: merged }),
    })
    if (saved.status === 401) return null
    if (saved.status === 409) return 'retry' as const
    if (!saved.ok) throw new Error('同期先に保存できません。端末に変更を保持しています。')
    revision++
  }
  const applied = await db.transaction('rw', db.decks, db.deckSync, async () => {
    if (!same(base, await db.deckSync.get('main'))) return null
    const current = await db.decks.toArray()
    const updated = same(local, current) ? merged : mergeDecks(local, current, merged).merged
    const currentById = new Map(current.map(deck => [deck.id, deck]))
    const ids = new Set(updated.map(deck => deck.id))
    const removed = current.filter(deck => !ids.has(deck.id)).map(deck => deck.id)
    const changed = updated.filter(deck => !same(deck, currentById.get(deck.id)))
    if (removed.length) await db.decks.bulkDelete(removed)
    if (changed.length) await db.decks.bulkPut(changed)
    if (!previous || previous.revision !== revision) await db.deckSync.put({ id: 'main', owner: remote.owner, revision, decks: merged })
    return { changed: removed.length > 0 || changed.length > 0, pending: !same(updated, merged) }
  })
  if (!applied) return 'retry' as const
  if (applied.changed) await markDirtySinceBackup()
  return { count: merged.length, conflicts, pending: applied.pending }
}

export async function syncDecks() {
  async function sync() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await syncOnce()
      if (result !== 'retry') return result
    }
    throw new Error('他の端末も更新中です。少し待ってから自動で再試行します。')
  }
  return navigator.locks ? navigator.locks.request('nijitool-deck-sync', sync) : sync()
}
