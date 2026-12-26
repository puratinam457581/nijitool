// 端末内の保存（IndexedDB、Dexie.js）。CLAUDE.md 6-5・6-6・docs/仕様_暗号化.md が正。
import Dexie, { type EntityTable, type Table } from 'dexie'
import type { SecondarySortCriterion } from './sort'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'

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
  /** この商品から実際に取得したカード番号。旧キャッシュでは初回のみ再取得して記録する。 */
  cardIds?: string[]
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

/** お気に入りのイラスト（印刷違いごと） */
export interface CardFavoriteRow {
  printingId: string
}

/** 買い物メモの1行。cardIdがあればカード、無ければ自由記入 */
export interface ShoppingItem {
  id: string
  cardId?: string
  /** 欲しいイラスト。null＝どれでもよい */
  printingId?: string | null
  /** 自由記入の内容 */
  text?: string
  /** 買う枚数（購入済みの行は、買った枚数） */
  quantity: number
  bought: boolean
  /** 実際に買ったイラストと、所持枚数に足した数（購入済みを外すときに戻す） */
  boughtPrintingId?: string
  added?: number
  /** 入れてあるメモ。無ければ最初のメモ */
  memoId?: string
  /** 自由記入の単価（円）。カードの単価はイラストごとに CardPriceRow に持つ */
  price?: number
  createdAt: string
  updatedAt: string
}

export interface ShoppingMemo {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

/** カードの目安の単価（円）。イラストごとに1つで、どのメモでも同じ値を使う */
export interface CardPriceRow {
  printingId: string
  price: number
}

/** 買取メモの行。売るカード・お店ごとの金額・覚えたお店の名前を、1つの表にまとめる */
export type SellRow = { id: string; updatedAt: string } & (
  | { type: 'item'; cardId: string; printingId: string; quantity: number; sold: boolean; removed?: number; createdAt: string }
  | { type: 'offer'; printingId: string; shop: string; price: number; checkedAt: string }
  | { type: 'shop'; name: string }
)

/** 前回の同期内容（お気に入り・所持枚数・買い物メモ）。端末とクラウドのどちらが変えたかの判定に使う */
export interface ListSyncRow<T> {
  id: 'main'
  owner: string
  revision: number
  items: T[]
}

/** 誤りメモ（CONTENTS.md 5-03 要素09・5-12）。カード番号と紐づける（名前は表示時に引く） */
export interface MistakeNoteRow {
  id: string
  cardId: string
  memo: string
  /** ISO8601 */
  createdAt: string
}

/**
 * 変更メモ（docs/実装の順番.md項目11）。カードデータ自体の変更履歴は、暗号化前の差分を平文で
 * 持つと機密データ漏えいになるため作らず、代わりにカード詳細に手動で残せるメモとして持つ
 * （要確認の印・誤りメモと同じ発想。【暫定仕様・2026-12-06】正式な形は未確定）
 */
export interface ChangeNoteRow {
  id: string
  cardId: string
  memo: string
  /** ISO8601 */
  createdAt: string
}

/** 設定（CONTENTS.md 5-11）。`show*` は「機能の表示」切替一覧（要素01）の各スイッチ */
export interface SettingsRow {
  id: 'main'
  autoSaveDeck: boolean
  /** デッキ欄の向き（5-07 要素05・5-11 要素02） */
  deckOrientation?: '10x5' | '5x10'
  /** 最後にバックアップを書き出した日時（ISO8601。5-11 要素04） */
  lastBackupAt?: string
  showOwnedCount?: boolean
  showCheckMark?: boolean
  showMistakeNote?: boolean
  showOwnedStatusFilter?: boolean
  showBackupReminder?: boolean
  dirtySinceBackup?: boolean
  persistFilterState?: boolean
  /** 並べ替えの第2基準（5-11 追加項目） */
  secondarySortCriterion?: SecondarySortCriterion
}

class NijitoolDB extends Dexie {
  deviceKey!: EntityTable<DeviceKeyRow, 'id'>
  manifestMeta!: EntityTable<ManifestMetaRow, 'id'>
  productMeta!: EntityTable<ProductMetaRow, 'id'>
  cards!: EntityTable<Card, 'id'>
  images!: EntityTable<ImageRow, 'printingId'>
  ownedCounts!: EntityTable<OwnedCountRow, 'printingId'>
  decks!: EntityTable<Deck, 'id'>
  deckSync!: EntityTable<{ id: 'main'; owner?: string; revision?: number; decks: Deck[] }, 'id'>
  cardFavorites!: EntityTable<CardFavoriteRow, 'printingId'>
  favoriteSync!: EntityTable<ListSyncRow<string>, 'id'>
  ownedSync!: EntityTable<ListSyncRow<[string, number]>, 'id'>
  shoppingItems!: EntityTable<ShoppingItem, 'id'>
  shoppingSync!: EntityTable<ListSyncRow<ShoppingItem>, 'id'>
  shoppingMemos!: EntityTable<ShoppingMemo, 'id'>
  memoSync!: EntityTable<ListSyncRow<ShoppingMemo>, 'id'>
  cardPrices!: EntityTable<CardPriceRow, 'printingId'>
  priceSync!: EntityTable<ListSyncRow<[string, number]>, 'id'>
  // 行の種類で項目が違うので、EntityTable ではなく Table にする
  sellRows!: Table<SellRow, string>
  sellSync!: EntityTable<ListSyncRow<SellRow>, 'id'>
  settings!: EntityTable<SettingsRow, 'id'>
  mistakeNotes!: EntityTable<MistakeNoteRow, 'id'>
  changeNotes!: EntityTable<ChangeNoteRow, 'id'>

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
    this.version(2).stores({
      decks: 'id, updatedAt',
    })
    this.version(3).stores({
      settings: 'id',
    })
    this.version(4).stores({
      mistakeNotes: 'id, cardId',
    })
    this.version(5).stores({
      changeNotes: 'id, cardId',
    })
    // 同期時の差分比較用に、前回の同期内容を端末に保持する。
    this.version(6).stores({ deckSync: 'id' })
    this.version(7).stores({ cardFavorites: 'printingId', favoriteSync: 'id' })
    this.version(8).stores({ ownedSync: 'id' })
    this.version(9).stores({ shoppingItems: 'id', shoppingSync: 'id' })
    this.version(10).stores({ shoppingMemos: 'id', memoSync: 'id', cardPrices: 'printingId', priceSync: 'id' })
    this.version(11).stores({ sellRows: 'id', sellSync: 'id' })
  }
}

export const db = new NijitoolDB()

export async function clearDeviceKey(): Promise<void> {
  await db.deviceKey.clear()
}
