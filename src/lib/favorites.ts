// お気に入りの読み書き。カードはイラスト（印刷違い）ごと、デッキはデッキごと
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import type { Card, Printing } from '../types/card'
import { db } from './db'
import { markDirtySinceBackup } from './settings'

export async function setCardFavorite(printingId: string, favorite: boolean): Promise<void> {
  if (favorite) await db.cardFavorites.put({ printingId })
  else await db.cardFavorites.delete(printingId)
  void markDirtySinceBackup()
}

/** デッキの並び順（更新日順）が変わらないよう、updatedAt は変えない */
export async function setDeckFavorite(id: string, favorite: boolean): Promise<void> {
  await db.decks.where('id').equals(id).modify((deck) => {
    if (favorite) deck.favorite = true
    else delete deck.favorite
  })
  void markDirtySinceBackup()
}

/** 絞り込みで見せるイラスト。お気に入りがあればその最初の1枚、なければ通常の1枚目 */
export function preferredPrinting(card: Card, favoritePrintingIds: ReadonlySet<string>): Printing {
  return card.printings.find((printing) => favoritePrintingIds.has(printing.printingId)) ?? card.printings[0]
}

const NO_FAVORITES: ReadonlySet<string> = new Set()

/** お気に入りのイラストの一覧。変更はすぐ画面に反映される */
export function useFavoritePrintingIds(): ReadonlySet<string> {
  const [ids, setIds] = useState(NO_FAVORITES)
  useEffect(() => {
    const subscription = liveQuery(() => db.cardFavorites.toArray()).subscribe((rows) => {
      setIds(new Set(rows.map((row) => row.printingId)))
    })
    return () => subscription.unsubscribe()
  }, [])
  return ids
}
