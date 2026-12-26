// カードのお気に入りと所持枚数の同期。デッキとは別の版番号で、同じ同期先にそれぞれ1件として保存する
import { db, type ListSyncRow } from './db'
import { deckSyncUrl } from './deckSync'
import { markDirtySinceBackup } from './settings'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** 所持枚数の1件（印刷違いの番号と枚数）。0枚は一覧に入れない */
export type OwnedEntry = [printingId: string, count: number]

/** 前回の同期内容を基準に、端末とクラウドで「付けた」「外した」の両方を取り込む */
export function mergeFavorites(base: string[], local: string[], remote: string[]): string[] {
  const [before, here, there] = [base, local, remote].map((list) => new Set(list))
  return [...new Set([...here, ...there])]
    .filter((id) => (here.has(id) === there.has(id) ? here.has(id) : !before.has(id)))
    .sort()
}

/** 片方だけが変えた枚数はその内容に、両方が変えた（最初の同期を含む）場合は多い方にする */
export function mergeOwned(base: OwnedEntry[], local: OwnedEntry[], remote: OwnedEntry[]): OwnedEntry[] {
  const [before, here, there] = [base, local, remote].map((list) => new Map(list))
  const ids = [...new Set([...here.keys(), ...there.keys()])].sort()
  const merged: OwnedEntry[] = []
  for (const id of ids) {
    const [o, a, b] = [before.get(id) ?? 0, here.get(id) ?? 0, there.get(id) ?? 0]
    const count = a === o ? b : b === o ? a : Math.max(a, b)
    if (count > 0) merged.push([id, count])
  }
  return merged
}

interface SyncList<T> {
  kind: 'favorites' | 'owned'
  label: string
  table: () => typeof db.favoriteSync | typeof db.ownedSync
  local: () => typeof db.cardFavorites | typeof db.ownedCounts
  read: () => Promise<T[]>
  write: (current: T[], next: T[]) => Promise<void>
  merge: (base: T[], local: T[], remote: T[]) => T[]
  valid: (item: unknown) => boolean
}

const favoriteList: SyncList<string> = {
  kind: 'favorites',
  label: 'お気に入り',
  table: () => db.favoriteSync,
  local: () => db.cardFavorites,
  read: async () => (await db.cardFavorites.toArray()).map((row) => row.printingId).sort(),
  write: async (current, next) => {
    const [before, after] = [new Set(current), new Set(next)]
    await db.cardFavorites.bulkDelete(current.filter((id) => !after.has(id)))
    await db.cardFavorites.bulkPut(next.filter((id) => !before.has(id)).map((printingId) => ({ printingId })))
  },
  merge: mergeFavorites,
  valid: (item) => typeof item === 'string' && item.length > 0,
}

const ownedList: SyncList<OwnedEntry> = {
  kind: 'owned',
  label: '所持枚数',
  table: () => db.ownedSync,
  local: () => db.ownedCounts,
  read: async () => (await db.ownedCounts.toArray())
    .filter((row) => row.count > 0)
    .map((row): OwnedEntry => [row.printingId, row.count])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  write: async (current, next) => {
    const [before, after] = [new Map(current), new Map(next)]
    await db.ownedCounts.bulkDelete(current.filter(([id]) => !after.has(id)).map(([id]) => id))
    await db.ownedCounts.bulkPut(next.filter(([id, count]) => before.get(id) !== count).map(([printingId, count]) => ({ printingId, count })))
  },
  merge: mergeOwned,
  valid: (item) => Array.isArray(item) && item.length === 2 && typeof item[0] === 'string' && item[0].length > 0
    && Number.isInteger(item[1]) && item[1] >= 1 && item[1] <= 99,
}

async function syncOnce<T>(list: SyncList<T>, useKnown = true) {
  const url = `${deckSyncUrl}?kind=${list.kind}`
  const known = useKnown ? await list.table().get('main') : undefined
  // 前回から変わっていなければ、中身を受け取り直さない
  const response = await fetch(known ? `${url}&knownRevision=${known.revision}` : url, { cache: 'no-store' })
  if (response.status === 401) return null
  if (!response.ok) throw new Error(`${list.label}の同期先に接続できません。`)
  const remote = await response.json()
  if (remote.unchanged === true) {
    if (!useKnown) throw new Error(`${list.label}の同期データを確認できません。`)
    if (!known || remote.owner !== known.owner || remote.revision !== known.revision) return syncOnce(list, false)
    remote[list.kind] = known.items
  }
  const items: unknown = remote[list.kind]
  if (!Array.isArray(items) || !items.every(list.valid)
    || !Number.isSafeInteger(remote.revision) || remote.revision < 0 || typeof remote.owner !== 'string' || !remote.owner) {
    throw new Error(`${list.label}の同期データを確認できません。`)
  }
  const [local, base] = await db.transaction('r', list.local(), list.table(), () =>
    Promise.all([list.read(), list.table().get('main')]))
  const previous = base?.owner === remote.owner ? base : undefined
  if (previous && remote.revision < previous.revision) throw new Error(`同期先のデータが古いため、端末の${list.label}を保持しています。`)
  const cloud = items as T[]
  const merged = list.merge((previous?.items ?? []) as T[], local, cloud)
  let revision: number = remote.revision
  if (!same(merged, cloud)) {
    const saved = await fetch(url, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision, [list.kind]: merged }),
    })
    if (saved.status === 401) return null
    if (saved.status === 409) return 'retry' as const
    if (!saved.ok) throw new Error(`${list.label}を同期先に保存できません。端末に変更を保持しています。`)
    revision++
  }
  const applied = await db.transaction('rw', list.local(), list.table(), async () => {
    if (!same(base, await list.table().get('main'))) return null
    const current = await list.read()
    // 同期中に端末で変えた分は残し、次の同期で送る
    const updated = same(local, current) ? merged : list.merge(local, current, merged)
    const changed = !same(current, updated)
    if (changed) await list.write(current, updated)
    if (!previous || previous.revision !== revision) {
      await list.table().put({ id: 'main', owner: remote.owner, revision, items: merged } as ListSyncRow<never>)
    }
    return { changed, pending: !same(updated, merged) }
  })
  if (!applied) return 'retry' as const
  if (applied.changed) await markDirtySinceBackup()
  return applied
}

async function syncList<T>(list: SyncList<T>) {
  async function sync() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await syncOnce(list)
      if (result !== 'retry') return result
    }
    throw new Error('他の端末も更新中です。少し待ってから自動で再試行します。')
  }
  return navigator.locks ? navigator.locks.request(`nijitool-${list.kind}-sync`, sync) : sync()
}

export const syncFavorites = () => syncList(favoriteList)
export const syncOwned = () => syncList(ownedList)
