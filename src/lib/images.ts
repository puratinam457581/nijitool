// 復号済み画像（db.images の Blob）を表示用URLに変換し、使い回す
import { db } from './db'

export { coverImageKey } from './imageKeys'

type Size = 'small' | 'large'

const urlCache = new Map<string, Partial<Record<Size, string>>>()

/** printingId・サイズに対応する表示用URLを返す。画像がなければ null */
export async function getImageUrl(printingId: string, size: Size): Promise<string | null> {
  const cached = urlCache.get(printingId)?.[size]
  if (cached) return cached

  const row = await db.images.get(printingId)
  if (!row) return null

  const url = URL.createObjectURL(row[size])
  const entry = urlCache.get(printingId) ?? {}
  entry[size] = url
  urlCache.set(printingId, entry)
  return url
}
