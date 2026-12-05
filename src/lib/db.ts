// 端末内の保存（IndexedDB、Dexie.js）。CLAUDE.md 6-5・6-6・docs/仕様_暗号化.md が正。
import Dexie, { type EntityTable } from 'dexie'
import type { Card } from '../types/card'

/** 端末に保存する鍵。non-extractable（取り出せない形）で保存する */
export interface DeviceKeyRow {
  id: 'main'
  key: CryptoKey
  /** この鍵がどのsaltから作られたか（参考情報。有効性の判定自体はkeyCheckで行う） */
  saltB64: string
}

/** 取得したmanifest.jsonの、鍵確認用の情報 */
export interface ManifestMetaRow {
  id: 'main'
  version: string
  updatedAt: string
  salt: string
  keyCheck: { iv: string; ciphertext: string }
}

/** 弾ごとの取得状況。ハッシュが変わっていなければ再取得しない */
export interface ProductMetaRow {
  id: string
  name: string
  releaseDate: string
  cardsHash: string
  imagesHash: string
}

/** 復号済みの画像（Blobで保存） */
export interface ImageRow {
  printingId: string
  small: Blob
  large: Blob
}

/** 所持枚数（印刷違いごと、0〜99）。CLAUDE.md 6-2 */
export interface OwnedCountRow {
  printingId: string
  count: number
}

class NijitoolDB extends Dexie {
  deviceKey!: EntityTable<DeviceKeyRow, 'id'>
  manifestMeta!: EntityTable<ManifestMetaRow, 'id'>
  productMeta!: EntityTable<ProductMetaRow, 'id'>
  cards!: EntityTable<Card, 'id'>
  images!: EntityTable<ImageRow, 'printingId'>
  ownedCounts!: EntityTable<OwnedCountRow, 'printingId'>

  constructor() {
    super('nijitool')
    this.version(1).stores({
      deviceKey: 'id',
      manifestMeta: 'id',
      productMeta: 'id',
      cards: 'id, *products, class, type, level',
      images: 'printingId',
      ownedCounts: 'printingId',
    })
  }
}

export const db = new NijitoolDB()

export async function clearDeviceKey(): Promise<void> {
  await db.deviceKey.clear()
}
