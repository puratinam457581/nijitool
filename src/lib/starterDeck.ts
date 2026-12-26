// スターターデッキの「1箱の中身」と、購入数に合わせた所持枚数の増減。
// 中身はデータに持たず、決まったルールから計算する
// （チャンネル1枚。レアリティSDRは通常版と★版を1枚ずつ、ほかは通常版4枚。カラーカードは数えない）。
// 本体と入力ページの両方から使う
import type { Card } from '../types/card'
import { db } from './db'
import { clampOwnedCount } from './ownedCounts'
import { seriesKeyOf } from './productSeries'
import { markDirtySinceBackup } from './settings'

/** デッキ部分の枚数（チャンネルを除く） */
export const STARTER_MAIN_SIZE = 50
/** 購入数の上限（4枚のカードが所持枚数の上限99を超えない数） */
export const MAX_STARTER_BOXES = 24

/** SDRのカードに、通常版と一緒に1枚入っている★版のレアリティ。このツールでは SDR★★ として登録している（利用者の指定） */
const STARTER_KIRA_RARITIES = ['SDR★★', 'SDR★']

export function isStarterDeck(productId: string): boolean {
  return seriesKeyOf(productId) === 'SD'
}

export interface StarterEntry {
  cardId: string
  printingId: string
  count: number
}

export interface StarterContents {
  entries: StarterEntry[]
  /** デッキ部分の合計 */
  main: number
  channel: number
  /** SDR（2枚入り）と4枚入りのカードの種類数 */
  sdrKinds: number
  fourKinds: number
  /** ★版が登録されていないSDRカードの種類数 */
  missingKira: number
  /** チャンネル1枚・デッキ50枚になっているか。違えば入力に漏れや誤りがある */
  complete: boolean
}

export function starterContents(cards: Card[], productId: string): StarterContents {
  const entries: StarterEntry[] = []
  let main = 0
  let channel = 0
  let sdrKinds = 0
  let fourKinds = 0
  let missingKira = 0
  for (const card of cards) {
    if (card.type === 'color' || !card.products.includes(productId)) continue
    const base = card.printings.find((p) => (p.kind ?? 'normal') === 'normal') ?? card.printings[0]
    if (!base) continue
    const add = (printingId: string, count: number) => {
      entries.push({ cardId: card.id, printingId, count })
      if (card.type === 'channel') channel += count
      else main += count
    }
    if (card.type === 'channel') {
      add(base.printingId, 1)
    } else if (base.rarity === 'SDR') {
      sdrKinds += 1
      add(base.printingId, 1)
      const kira = card.printings.find((p) => STARTER_KIRA_RARITIES.includes(p.rarity ?? ''))
      if (kira) add(kira.printingId, 1)
      else missingKira += 1
    } else {
      fourKinds += 1
      add(base.printingId, 4)
    }
  }
  return { entries, main, channel, sdrKinds, fourKinds, missingKira, complete: main === STARTER_MAIN_SIZE && channel === 1 }
}

/** 購入数は所持枚数と同じ表に置く（所持枚数と一緒に、同期とバックアップに入る） */
export function starterBoxRowId(productId: string): string {
  return `set:${productId}`
}

/** 1箱分を足す（delta=1）か引く（delta=-1）。購入数が0や上限のときは何もしない */
export async function changeStarterBoxes(productId: string, contents: StarterContents, delta: 1 | -1): Promise<void> {
  const boxRowId = starterBoxRowId(productId)
  await db.transaction('rw', db.ownedCounts, async () => {
    const boxes = (await db.ownedCounts.get(boxRowId))?.count ?? 0
    const next = boxes + delta
    if (next < 0 || next > MAX_STARTER_BOXES) return
    const rows = await db.ownedCounts.bulkGet(contents.entries.map((entry) => entry.printingId))
    await db.ownedCounts.bulkPut(contents.entries.map((entry, index) => ({
      printingId: entry.printingId,
      count: clampOwnedCount((rows[index]?.count ?? 0) + delta * entry.count),
    })))
    await db.ownedCounts.put({ printingId: boxRowId, count: next })
  })
  void markDirtySinceBackup()
}
