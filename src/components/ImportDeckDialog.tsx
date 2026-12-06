// CONTENTS.md 5-10 ダイアログ：デッキの読み込み
import { useState } from 'react'
import { decodeDeck, type DecodedDeck } from '../lib/deckCode'
import { importDeck } from '../lib/decks'
import type { Card } from '../types/card'
import { Dialog } from './Dialog'

interface ImportDeckDialogProps {
  cardsById: Map<string, Card>
  /** URL `#deck=コード` から開いたときなど、あらかじめコードを入れた状態にしたいときに渡す */
  initialCode?: string
  onImported: (deckId: string) => void
  onClose: () => void
}

export function ImportDeckDialog({ cardsById, initialCode, onImported, onClose }: ImportDeckDialogProps) {
  const initialDecoded = initialCode ? decodeDeck(initialCode.trim()) : null
  const [code, setCode] = useState(initialCode ?? '')
  const [decoded, setDecoded] = useState<DecodedDeck | null>(initialDecoded)
  const [showError, setShowError] = useState(Boolean(initialCode) && initialDecoded === null)
  const [saving, setSaving] = useState(false)

  function handleChange(value: string) {
    setCode(value)
    const trimmed = value.trim()
    if (!trimmed) {
      setDecoded(null)
      setShowError(false)
      return
    }
    const result = decodeDeck(trimmed)
    setDecoded(result)
    setShowError(result === null)
  }

  async function handleSave() {
    if (!decoded) return
    setSaving(true)
    const deck = await importDeck(decoded)
    onImported(deck.id)
  }

  const channel = decoded?.channelId ? (cardsById.get(decoded.channelId) ?? null) : null
  const totalCount = decoded ? decoded.cards.reduce((sum, entry) => sum + entry.count, 0) : 0

  return (
    <Dialog ariaLabel="デッキの読み込み" onClose={onClose} maxWidthPx={560}>
      <div className="flex flex-col gap-4 p-6">
        <h2 className="text-lg font-bold text-text-main">デッキの読み込み</h2>

        <textarea
          autoFocus
          value={code}
          onChange={(event) => handleChange(event.target.value)}
          placeholder="デッキコードを貼り付け"
          rows={3}
          className="w-full resize-none rounded-md border border-border p-2 text-sm text-text-main outline-none focus:border-secondary"
        />

        {showError && <p className="text-sm text-error">このデッキコードは読み込めません</p>}

        {decoded && (
          <div className="rounded-md border border-border p-3">
            <p className="font-bold text-text-main">{decoded.name || '無題のデッキ'}</p>
            <p className="mt-1 text-sm text-text-muted">
              {decoded.channelId
                ? (channel?.name ?? `不明なカード（${decoded.channelId}）`)
                : 'チャンネル未選択'}
            </p>
            <p className="mt-1 text-sm text-text-muted">{totalCount}枚</p>
            <ul className="mt-2 flex flex-col gap-1 text-xs">
              {decoded.cards.map((entry, index) => {
                const card = cardsById.get(entry.cardId)
                return (
                  <li key={index} className={card ? 'text-text-main' : 'text-text-muted'}>
                    {entry.count} {card ? card.name : `不明なカード（${entry.cardId}）`}
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <button
          type="button"
          disabled={!decoded || saving}
          onClick={() => void handleSave()}
          className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          デッキとして保存
        </button>
      </div>
    </Dialog>
  )
}
