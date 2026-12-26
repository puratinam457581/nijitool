import { liveQuery } from 'dexie'
import { useSyncExternalStore } from 'react'
import { db } from './db'
import { deckSyncUrl, syncDecks } from './deckSync'
import { syncFavorites, syncMemos, syncOwned, syncPrices, syncSell, syncShopping } from './listSync'

let status: { signedIn: boolean; busy: boolean; message: string } = { signedIn: false, busy: false, message: '' }
const listeners = new Set<() => void>()
let refresh: (() => void) | undefined
let activeSync: ReturnType<typeof syncAll> | undefined
let changingSession = false

/** 所持枚数は続けて入力することが多いので、手が止まってからまとめて送る */
export const OWNED_SEND_DELAY = 5000
let ownedChangedAt = 0

/** デッキの後に、カードのお気に入りと所持枚数を同期する。そちらが失敗しても、デッキの結果は残す */
async function syncAll() {
  const result = await syncDecks()
  if (!result) return null
  // 残りの同期を待つ間に保存したデッキも、次の同期の対象にする
  update({ signedIn: true })
  let pending = result.pending
  const errors: string[] = []
  const always = [syncFavorites, syncMemos, syncShopping, syncPrices, syncSell]
  const lists = Date.now() - ownedChangedAt < OWNED_SEND_DELAY ? always : [...always, syncOwned]
  for (const sync of lists) {
    try {
      pending = !!(await sync())?.pending || pending
    } catch (error) {
      errors.push(error instanceof Error ? error.message : '同期できないデータがあります。')
    }
  }
  return { ...result, pending, listError: errors.join(' ') }
}

function update(patch: Partial<typeof status>) {
  status = { ...status, ...patch }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useDeckSyncStatus() {
  return useSyncExternalStore(subscribe, () => status)
}

export async function changeDeckSyncSession(credential?: string) {
  if (changingSession) return
  changingSession = true
  try {
    await activeSync?.catch(() => {})
    update({ busy: true, message: '' })
    const response = await fetch(deckSyncUrl, credential
      ? { method: 'POST', headers: { Authorization: 'Bearer ' + credential } }
      : { method: 'DELETE' })
    if (!response.ok) throw new Error(response.status === 403 ? '同期用のGoogleアカウントを確認してください。' : '同期先に接続できません。')
    update({ signedIn: !!credential, busy: false })
    if (credential) refresh?.()
  } catch (error) {
    update({ busy: false, message: error instanceof Error ? error.message : '同期先に接続できません。' })
  } finally {
    changingSession = false
  }
}

export function startDeckSync() {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending = false

  function schedule() {
    if (stopped) return
    clearTimeout(timer)
    timer = setTimeout(() => void run(), 800)
  }

  async function run() {
    if (stopped) return
    if (status.busy || changingSession) {
      pending = true
      return
    }
    if (!navigator.onLine) {
      if (status.signedIn) update({ message: 'オフラインです。変更は端末に保存されています。' })
      return
    }
    pending = false
    update({ busy: true })
    try {
      activeSync = syncAll()
      const result = await activeSync
      update(result ? {
        signedIn: true,
        message: `デッキ${result.count}件を同期しました。${result.conflicts ? ' 同時編集の内容は別のデッキとして保存しました。' : ''}${result.listError ? ' ' + result.listError : ''}`,
      } : { signedIn: false, message: '' })
      if (result?.pending) schedule()
    } catch (error) {
      update({ message: error instanceof Error ? error.message : '接続が回復したら自動で再試行します。' })
    } finally {
      activeSync = undefined
      update({ busy: false })
      if (pending) schedule()
    }
  }

  const subscription = liveQuery(() => Promise.all([db.decks.toArray(), db.cardFavorites.toArray(), db.shoppingItems.toArray(), db.shoppingMemos.toArray(), db.cardPrices.toArray(), db.sellRows.toArray()])).subscribe({
    // 最初の同期中はまだログイン済みと分からないので、その間の変更も拾う
    next: () => { if (status.signedIn || status.busy) schedule() },
    error: () => update({ message: '端末のデッキを読み込めません。' }),
  })
  let ownedTimer: ReturnType<typeof setTimeout> | undefined
  let firstOwned = true
  const ownedSubscription = liveQuery(() => db.ownedCounts.toArray()).subscribe({
    next: () => {
      // 開いた直後の読み込みは、入力とは数えない
      if (firstOwned) {
        firstOwned = false
        return
      }
      ownedChangedAt = Date.now()
      clearTimeout(ownedTimer)
      ownedTimer = setTimeout(() => { if (status.signedIn) schedule() }, OWNED_SEND_DELAY)
    },
    error: () => update({ message: '端末の所持枚数を読み込めません。' }),
  })
  const poll = setInterval(() => {
    if (status.signedIn && document.visibilityState === 'visible') schedule()
  }, 15_000)
  const wake = () => { if (document.visibilityState === 'visible') schedule() }
  refresh = schedule
  window.addEventListener('online', wake)
  window.addEventListener('offline', wake)
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', wake)
  schedule()
  return () => {
    stopped = true
    if (refresh === schedule) refresh = undefined
    clearTimeout(timer)
    clearInterval(poll)
    subscription.unsubscribe()
    ownedSubscription.unsubscribe()
    clearTimeout(ownedTimer)
    ownedChangedAt = 0
    window.removeEventListener('online', wake)
    window.removeEventListener('offline', wake)
    window.removeEventListener('focus', wake)
    document.removeEventListener('visibilitychange', wake)
  }
}
