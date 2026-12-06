// 所持枚数の読み書き（CLAUDE.md 6-2。印刷違いごと、0〜99）
import { db } from './db'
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
