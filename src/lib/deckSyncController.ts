import { liveQuery } from 'dexie'
import { useSyncExternalStore } from 'react'
import { db } from './db'
import { deckSyncUrl, syncDecks } from './deckSync'

let status: { signedIn: boolean; busy: boolean; message: string } = { signedIn: false, busy: false, message: '' }
const listeners = new Set<() => void>()
let refresh: (() => void) | undefined
let activeSync: Promise<Awaited<ReturnType<typeof syncDecks>>> | undefined
let changingSession = false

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
      activeSync = syncDecks()
      const result = await activeSync
      update(result ? {
        signedIn: true,
        message: `デッキ${result.count}件を同期しました。${result.conflicts ? ' 同時編集の内容は別のデッキとして保存しました。' : ''}`,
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

  const subscription = liveQuery(() => db.decks.toArray()).subscribe({
    next: () => { if (status.signedIn) schedule() },
    error: () => update({ message: '端末のデッキを読み込めません。' }),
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
    window.removeEventListener('online', wake)
    window.removeEventListener('offline', wake)
    window.removeEventListener('focus', wake)
    document.removeEventListener('visibilitychange', wake)
  }
}
