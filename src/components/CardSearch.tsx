// 名前などで探してカードを1枚選ぶ（買い物メモ・買取メモの「カードを追加」）
import { useMemo, useState } from 'react'
import { searchCards } from '../lib/search'
import type { Card } from '../types/card'
import { MemoCardImage } from './MemoCardImage'

const SEARCH_LIMIT = 30

export function CardSearch({ cards, onPick }: { cards: Card[]; onPick: (card: Card) => void }) {
  const [keyword, setKeyword] = useState('')
  const results = useMemo(
    () => (keyword.trim() ? searchCards(cards.filter((card) => card.type !== 'color'), keyword) : []),
    [cards, keyword],
  )
  return (
    <>
      <input
        autoFocus
        type="text"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        placeholder="名前・効果・タグ・番号で検索"
        aria-label="カードを検索"
        className="h-11 rounded-md border border-border px-3 text-sm outline-none focus:border-secondary"
      />
      {keyword.trim() && <p className="text-xs text-text-muted">{results.length}件{results.length > SEARCH_LIMIT && `（先頭の${SEARCH_LIMIT}件を表示。言葉を足すと絞れます）`}</p>}
      <ul className="flex max-h-[50dvh] flex-col overflow-y-auto">
        {results.slice(0, SEARCH_LIMIT).map((card) => (
          <li key={card.id}>
            <button type="button" onClick={() => onPick(card)} className="flex w-full items-center gap-3 border-b border-border py-2 text-left hover:bg-sky-light">
              <MemoCardImage image={card.printings[0]?.image} name={card.name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-text-main">{card.name}</span>
                <span className="block text-xs text-text-muted">{card.id}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
