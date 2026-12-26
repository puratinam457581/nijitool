import { useEffect, useRef, useState } from 'react'
import { changeDeckSyncSession, useDeckSyncStatus } from '../lib/deckSyncController'

interface GoogleIdentity {
  initialize(config: { client_id: string; callback: (response: { credential: string }) => void }): void
  renderButton(node: HTMLElement, options: { type: string; text: string }): void
}

export function DeckSync() {
  const host = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState('')
  const { signedIn, busy, message: syncMessage } = useDeckSyncStatus()
  const setup = new URLSearchParams(window.location.search).has('sync-setup')
  useEffect(() => {
    if (!setup && signedIn) return
    const node = host.current!
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onload = () => {
      const identity = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id
      if (!identity) return setMessage('Googleログインを読み込めません。')
      identity.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: async ({ credential }) => {
          if (!node.isConnected) return
          try {
            if (setup) {
              const payload = credential.split('.')[1]
              const { sub } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
              if (typeof sub !== 'string' || !/^\d{1,255}$/.test(sub)) throw new Error('Googleのアカウント番号を確認できません。')
              // 初回登録用の表示だけ。同期時の署名とアカウントの検証はサーバーで行う。
              setMessage('同期設定用のアカウント番号 ' + sub)
            } else {
              await changeDeckSyncSession(credential)
            }
          } catch (error) {
            setMessage(error instanceof Error ? error.message : '同期を再試行してください。')
          }
        },
      })
      identity.renderButton(node, { type: 'standard', text: 'signin_with' })
    }
    script.onerror = () => setMessage('Googleログインを読み込めません。')
    document.head.append(script)
    return () => {
      script.onload = null
      script.remove()
      node.replaceChildren()
    }
  }, [setup, signedIn])
  return <div className="space-y-2 text-sm">
    <p>{setup ? 'Googleでログインして、同期設定用のアカウント番号を表示します。' : '同じGoogleアカウントでログインした端末間で、デッキ・お気に入り・所持枚数を自動で同期します。'}</p>
    {(setup || !signedIn) && <div hidden={!setup && busy} ref={host} />}
    {!setup && signedIn && <button type="button" disabled={busy} onClick={() => void changeDeckSyncSession()}
      className="rounded-md border border-border px-3 py-1.5 font-bold disabled:opacity-50">ログアウト</button>}
    <p role="status">{setup ? message : busy ? '同期中…' : syncMessage || message}</p>
  </div>
}
