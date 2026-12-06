// CONTENTS.md未記載（docs/実装の順番.md項目10）。デッキ編成で、所持枚数がデッキの必要枚数に満たないカードを一覧表示する。
// 折りたたみ、初期は閉じる（AnalysisPanelと同じ見た目）。価格・購入リンクは含めない
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { missingCards } from '../lib/deckAnalysis'
import type { Card } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

interface MissingCardsPanelProps {
  cards: DeckCardEntry[]
  cardsById: Map<string, Card>
  ownedCountByPrintingId: Map<string, number>
  onSelectCard: (cardId: string) => void
}

export function MissingCardsPanel({ cards, cardsById, ownedCountByPrintingId, onSelectCard }: MissingCardsPanelProps) {
  const [isOpen, setIsOpen] = useState(false)
  const rows = missingCards(cards, ownedCountByPrintingId)

  if (rows.length === 0) return null

  return (
    <div className="rounded-md border border-border">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-bold text-text-main"
      >
        <span>
          不足カード一覧 <span className="font-normal text-text-muted">{rows.length}件</span>
        </span>
        {isOpen ? <ChevronUp className="size-4 text-text-muted" /> : <ChevronDown className="size-4 text-text-muted" />}
      </button>

      {isOpen && (
        <ul className="border-t border-border">
          {rows.map((row) => {
            const card = cardsById.get(row.cardId)
            return (
              <li key={row.cardId}>
                <button
                  type="button"
                  onClick={() => onSelectCard(row.cardId)}
                  className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-b-0 hover:bg-background"
                >
                  <span className="truncate text-text-main">{card ? card.name : `不明なカード（${row.cardId}）`}</span>
                  <span className="shrink-0 text-xs font-bold text-error">
                    所持 {row.owned}/{row.needed}枚（あと{row.shortfall}枚）
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
