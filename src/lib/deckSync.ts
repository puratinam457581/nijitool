import { db } from './db'
import type { Deck } from '../types/deck'
import { markDirtySinceBackup } from './settings'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function mergeDecks(base: Deck[], local: Deck[], remote: Deck[]) {
  const [previous, here, there] = [base, local, remote].map(list => new Map(list.map(deck => [deck.id, deck])))
  const merged: Deck[] = []
  let conflicts = 0
  for (const id of new Set([...here.keys(), ...there.keys()])) {
    const a = here.get(id)
    const b = there.get(id)
    const original = previous.get(id)
    if (same(a, b) || same(a, original)) {
      if (b) merged.push(b)
    } else if (same(b, original)) {
      if (a) merged.push(a)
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

export async function syncDecks(token: string) {
  const url = import.meta.env.BASE_URL + 'api/decks'
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  const response = await fetch(url, { headers, cache: 'no-store' })
  if (response.status === 403) throw new Error('同期用のGoogleアカウントを確認してください。')
  if (!response.ok) throw new Error('同期先に接続できません。')
  const remote = await response.json()
  if (!validDecks(remote.decks) || !Number.isSafeInteger(remote.revision)) throw new Error('同期データを確認できません。')
  const local = await db.decks.toArray()
  if (!validDecks(local)) throw new Error('端末のデッキを確認してください。')
  const base = await db.deckSync.get('main')
  if (remote.revision === 0 && base?.decks.length) throw new Error('同期先が初期状態です。データベースの接続先を確認してください。')
  const { merged, conflicts } = mergeDecks(base?.decks ?? [], local, remote.decks)
  const removed = local.filter(deck => !merged.some(item => item.id === deck.id))
  if (removed.length && !window.confirm('他の端末で削除したデッキをこの端末でも削除しますか？\n' + removed.map(deck => deck.name).join('\n'))) return '同期を中止しました。'
  const cloudRemoved = remote.decks.filter((deck: Deck) => !merged.some(item => item.id === deck.id))
  if (cloudRemoved.length && !window.confirm('クラウドから次のデッキを削除しますか？\n' + cloudRemoved.map((deck: Deck) => deck.name).join('\n'))) return '同期を中止しました。'
  const cloudById = new Map<string, Deck>(remote.decks.map((deck: Deck) => [deck.id, deck]))
  if (merged.length !== cloudById.size || merged.some(deck => !same(deck, cloudById.get(deck.id)))) {
    const saved = await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ revision: remote.revision, decks: merged }) })
    if (saved.status === 409) throw new Error('他の端末が更新しました。再度同期してください。')
    if (!saved.ok) throw new Error('同期先に保存できません。端末に変更を保持しています。')
  }
  await db.transaction('rw', db.decks, db.deckSync, async () => {
    if (!same(local, await db.decks.toArray()) || !same(base, await db.deckSync.get('main'))) throw new Error('同期中に変更がありました。再度同期してください。')
    await db.decks.bulkDelete(removed.map(deck => deck.id))
    await db.decks.bulkPut(merged)
    await db.deckSync.put({ id: 'main', decks: merged })
  })
  if (!same(local, merged)) await markDirtySinceBackup()
  return 'デッキ' + merged.length + '件を同期しました。' + (conflicts ? '同時変更が' + conflicts + '件あり、編集内容を残しました。' : '')
}
