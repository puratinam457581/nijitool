// 所持枚数の読み書き（CLAUDE.md 6-2。印刷違いごと、0〜99）
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db, type OwnedCountRow } from './db'
import { markDirtySinceBackup } from './settings'

export function clampOwnedCount(count: number): number {
  return Math.max(0, Math.min(99, Math.round(count)))
}

export async function setOwnedCount(printingId: string, count: number): Promise<number> {
  const clamped = clampOwnedCount(count)
  await db.ownedCounts.put({ printingId, count: clamped })
  void markDirtySinceBackup()
  return clamped
}

/** 所持枚数の一覧。他の端末から同期された変更も、開いている画面にすぐ反映する */
export function useOwnedCounts() {
  const [rows, setRows] = useState<OwnedCountRow[]>([])
  useEffect(() => {
    const subscription = liveQuery(() => db.ownedCounts.toArray()).subscribe(setRows)
    return () => subscription.unsubscribe()
  }, [])
  return [rows, setRows] as const
}
