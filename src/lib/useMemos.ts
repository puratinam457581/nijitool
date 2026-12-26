// 買い物メモの一覧を、変更に追いかけて返す
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db, type ShoppingMemo } from './db'
import { listMemos } from './shoppingList'

export function useMemos(): ShoppingMemo[] {
  const [memos, setMemos] = useState<ShoppingMemo[]>([])
  useEffect(() => {
    const subscription = liveQuery(async () => listMemos(await db.shoppingMemos.toArray(), await db.shoppingItems.toArray()))
      .subscribe(setMemos)
    return () => subscription.unsubscribe()
  }, [])
  return memos
}
