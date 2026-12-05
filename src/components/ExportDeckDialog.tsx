// CONTENTS.md 5-09 ダイアログ：デッキの書き出し（画像の書き出しは次回対応）
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { deckUrl, encodeDeck } from '../lib/deckCode'
import { buildDeckText } from '../lib/deckExport'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { Dialog } from './Dialog'

interface ExportDeckDialogProps {
  deck: Deck
  channel: Card | null
  cardsById: Map<string, Card>
  onCopy: (message: string) => void
  onClose: () => void
}

export function ExportDeckDialog({ deck, channel, cardsById, onCopy, onClose }: ExportDeckDialogProps) {
  const code = encodeDeck(deck)
  const url = deckUrl(code)
  const text = buildDeckText(deck, channel, cardsById)
  const [qrUrl, setQrUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void QRCode.toDataURL(url, { margin: 1, width: 200 }).then((dataUrl) => {
      if (!cancelled) setQrUrl(dataUrl)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  async function copy(value: string) {
    await navigator.clipboard.writeText(value)
    onCopy('コピーしました')
  }

  return (
    <Dialog ariaLabel="デッキの書き出し" onClose={onClose} maxWidthPx={560}>
      <div className="flex flex-col gap-6 p-6">
        <div>
          <h2 className="text-lg font-bold text-text-main">デッキの書き出し</h2>
          <p className="mt-1 text-xs text-text-muted">画像の書き出しは次の依頼で対応します。</p>
        </div>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-muted">デッキコード</h3>
          <div className="flex items-start gap-2">
            <textarea
              readOnly
              value={code}
              rows={2}
              className="w-full resize-none rounded-md border border-border p-2 text-xs text-text-main"
            />
            <button
              type="button"
              onClick={() => void copy(code)}
              className="shrink-0 rounded-full bg-primary px-3 py-2 text-xs font-bold text-white hover:brightness-110"
            >
              コピー
            </button>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-muted">QRコード</h3>
          <div className="flex justify-center">
            {qrUrl ? (
              <img src={qrUrl} alt="デッキのQRコード" className="size-40" />
            ) : (
              <div className="size-40 bg-sky-light" />
            )}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-muted">テキスト</h3>
          <div className="flex items-start gap-2">
            <textarea
              readOnly
              value={text}
              rows={Math.min(10, deck.cards.length + 3)}
              className="w-full resize-none rounded-md border border-border p-2 text-xs text-text-main"
            />
            <button
              type="button"
              onClick={() => void copy(text)}
              className="shrink-0 rounded-full bg-primary px-3 py-2 text-xs font-bold text-white hover:brightness-110"
            >
              コピー
            </button>
          </div>
        </section>
      </div>
    </Dialog>
  )
}
