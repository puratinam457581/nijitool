// CONTENTS.md 5-09 ダイアログ：デッキの書き出し
import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { deckUrl, encodeDeck } from '../lib/deckCode'
import { buildDeckText } from '../lib/deckExport'
import { deckImageFileName, renderDeckImage, type DeckImageOrder } from '../lib/deckImage'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'
import { Dialog } from './Dialog'
import { Segmented } from './Segmented'

const ORDER_OPTIONS: { value: DeckImageOrder; label: string }[] = [
  { value: 'A', label: '並び順A' },
  { value: 'B', label: '並び順B' },
]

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
  const [order, setOrder] = useState<DeckImageOrder>('A')
  const [imageBlob, setImageBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const previewUrlRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void QRCode.toDataURL(url, { margin: 1, width: 200 }).then((dataUrl) => {
      if (!cancelled) setQrUrl(dataUrl)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  useEffect(() => {
    if (!qrUrl) return
    let cancelled = false
    setImageError(null)
    void renderDeckImage(deck, channel, cardsById, order, code, qrUrl)
      .then((blob) => {
        if (cancelled) return
        setImageBlob(blob)
        const nextUrl = URL.createObjectURL(blob)
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = nextUrl
        setPreviewUrl(nextUrl)
      })
      .catch(() => {
        if (!cancelled) setImageError('画像を作れませんでした。もう一度お試しください')
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, channel, cardsById, order, qrUrl, code])

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [])

  async function copy(value: string) {
    await navigator.clipboard.writeText(value)
    onCopy('コピーしました')
  }

  function handleSaveImage() {
    if (!imageBlob) return
    const url = URL.createObjectURL(imageBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = deckImageFileName(deck.name)
    link.click()
    URL.revokeObjectURL(url)
    onCopy('画像を保存しました')
  }

  return (
    <Dialog ariaLabel="デッキの書き出し" onClose={onClose} maxWidthPx={560}>
      <div className="flex flex-col gap-6 p-6">
        <div>
          <h2 className="text-lg font-bold text-text-main">デッキの書き出し</h2>
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-muted">画像</h3>
            <Segmented value={order} options={ORDER_OPTIONS} onChange={setOrder} />
          </div>
          <div className="flex items-center justify-center rounded-md border border-border bg-background p-2">
            {previewUrl ? (
              <img src={previewUrl} alt="デッキ画像のプレビュー" className="w-full rounded-sm" />
            ) : (
              <div className="flex h-40 w-full items-center justify-center text-xs text-text-muted">
                {imageError ?? '画像を作っています…'}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleSaveImage}
            disabled={!imageBlob}
            className="mt-2 w-fit rounded-full bg-primary px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            画像を保存
          </button>
        </section>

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
