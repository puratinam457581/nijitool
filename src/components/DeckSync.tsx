import { useEffect, useRef, useState } from 'react'
import { syncDecks } from '../lib/deckSync'

interface GoogleIdentity {
  initialize(config: { client_id: string; callback: (response: { credential: string }) => void }): void
  renderButton(node: HTMLElement, options: { type: string; text: string }): void
}

export function DeckSync() {
  const host = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const setup = new URLSearchParams(window.location.search).has('sync-setup')
  useEffect(() => {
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
          setBusy(true)
          setMessage('同期中…')
          try {
            if (setup) {
              const payload = credential.split('.')[1]
              const { sub } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
              if (typeof sub !== 'string' || !/^\d{1,255}$/.test(sub)) throw new Error('Googleのアカウント番号を確認できません。')
              // 初回登録用の表示だけ。同期時の署名とアカウントの検証はサーバーで行う。
              setMessage('同期設定用のアカウント番号 ' + sub)
            } else {
              setMessage(await syncDecks(credential))
            }
          } catch (error) {
            setMessage(error instanceof Error ? error.message : '同期を再試行してください。')
          } finally {
            setBusy(false)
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
  }, [setup])
  return <div className="space-y-2 text-sm">
    <p>{setup ? 'Googleでログインして、同期設定用のアカウント番号を表示します。' : 'Googleでログインすると、この端末とクラウドのデッキを同期します。'}</p>
    <div hidden={busy} ref={host} />
    <p role="status">{message}</p>
  </div>
}
