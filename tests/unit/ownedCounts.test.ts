import { beforeEach, describe, expect, it } from 'vitest'
import { clampOwnedCount, setOwnedCount } from '../../src/lib/ownedCounts'
import { db } from '../../src/lib/db'

describe('clampOwnedCount', () => {
  it('0未満は0にする', () => {
    expect(clampOwnedCount(-1)).toBe(0)
  })

  it('99より大きい値は99にする', () => {
    expect(clampOwnedCount(100)).toBe(99)
  })

  it('範囲内の値はそのまま', () => {
    expect(clampOwnedCount(3)).toBe(3)
  })
})

describe('setOwnedCount', () => {
  beforeEach(async () => {
    await db.ownedCounts.clear()
  })

  it('端末に保存し、保存した値を返す', async () => {
    const result = await setOwnedCount('NJ-T01-001-N', 3)
    expect(result).toBe(3)
    expect((await db.ownedCounts.get('NJ-T01-001-N'))?.count).toBe(3)
  })

  it('範囲外の値は保存前にクランプされる', async () => {
    const result = await setOwnedCount('NJ-T01-001-N', 150)
    expect(result).toBe(99)
    expect((await db.ownedCounts.get('NJ-T01-001-N'))?.count).toBe(99)
  })
})
