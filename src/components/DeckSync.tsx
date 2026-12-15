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
            setMessage(await syncDecks(credential))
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
  }, [])
  return <div className="space-y-2 text-sm">
    <p>Googleでログインすると、この端末とクラウドのデッキを同期します。</p>
    <div hidden={busy} ref={host} />
    <p role="status">{message}</p>
  </div>
}
