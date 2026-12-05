// カードデータの型定義（docs/仕様_カードデータ.md が正）

/** 7色 */
export type Color = 'R' | 'O' | 'Y' | 'G' | 'B' | 'I' | 'V'

/** カードの種類 */
export type CardType = 'liver' | 'event' | 'stage' | 'channel'

/** クラス */
export type CardClass = 'sol' | 'luna' | 'comet' | 'stella'

/** 印刷違い（パラレルなど）1件分 */
export interface Printing {
  /** `<カード番号>-<レアリティ記号>` 形式。例: NJ-DM01-001-R */
  printingId: string
  /** 画面表示用のレアリティ文字列。パラレルは末尾に★（例: "SR★"） */
  rarity: string
  /** 画像を探すための鍵。現状は printingId と同じ値 */
  image: string
}

/** カード1枚分のデータ */
export interface Card {
  /** カード番号（唯一の目印）。例: NJ-DM01-001 */
  id: string
  name: string
  /** 検索用の読み（ひらがな） */
  nameKana: string
  type: CardType
  class: CardClass
  /** リバーのみ。0〜7 */
  level?: number
  /** リバーのみ */
  power?: number
  /** カード自身の色 */
  colors: Color[]
  /** トリガーとして使える色。無ければ空配列 */
  triggerColors: Color[]
  /** #を付けずに保存する */
  tags: string[]
  /** 【限定】の条件があるか */
  limited: boolean
  /** IRIS ONE 対象か */
  irisOne: boolean
  /** キーワード能力（例: ["ブロッカー"]） */
  keywords: string[]
  /** 効果テキスト。【】付きの決まった表記のまま保存する */
  text: string
  /** 関連カードのカード番号 */
  relatedLivers: string[]
  /** 収録されている商品（弾）コード */
  products: string[]
  /** 別の弾での再録元がある場合のみ、そのカード番号 */
  reprintOf?: string
  /** 印刷違いの一覧（最低1件） */
  printings: Printing[]
}
