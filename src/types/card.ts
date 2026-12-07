// カードデータの型定義（docs/仕様_カードデータ.md が正）

/** 7色 */
export type Color = 'R' | 'O' | 'Y' | 'G' | 'B' | 'I' | 'V'

/**
 * 【限定】の条件。無ければ null。
 * kind: "name" は、value にこのカード自身や特定のライバーの名前を入れる。
 *   デッキのチャンネルカードの relatedLivers にその名前が含まれるときだけ入れられる
 * kind: "tag" は、value にタグ名（#なし）を入れる。
 *   デッキのチャンネルカードの tags にそのタグが含まれるときだけ入れられる
 * kind: "selfTag" は、実物カードの「限定:同じ#」の表記に対応する（value は使わず空文字）。
 *   このカード自身の tags と、デッキのチャンネルカードの tags に、1つでも共通するタグがあれば入れられる。
 *   【暫定仕様・2026-12-06】公式の詳細ルールがまだ出ていないため、
 *   「1つでも共通すればOK」という最も緩い解釈で実装している。正式ルールが分かり次第見直す
 */
export interface Limited {
  kind: 'name' | 'tag' | 'selfTag'
  value: string
}

/** カードの種類 */
export type CardType = 'liver' | 'event' | 'stage' | 'channel'

/** クラス */
export type CardClass = 'sol' | 'luna' | 'comet' | 'stella'

/**
 * 印刷違いの版の種類。レアリティとは別の軸（★はパラレルの印ではなく特別イラスト版の印）
 * - normal: 通常版
 * - parallel: パラレル版
 * - special: 特別イラスト版（レアリティ表記は末尾に★、例: "SR★"）
 * - specialSigned: 特別イラスト＋サイン箔版（レアリティ表記は末尾に★★、例: "SR★★"）
 */
export type PrintingKind = 'normal' | 'parallel' | 'special' | 'specialSigned'

/** 印刷違い（パラレル・特別イラスト版など）1件分 */
export interface Printing {
  /** カード番号に、版を表す印を付けた形。通常版は印を付けずカード番号そのまま。例: NJ-BP01-085 / NJ-BP01-085-S2 */
  printingId: string
  /** 版の種類。省略時は通常版（'normal'）として扱う */
  kind?: PrintingKind
  /** 画面表示用のレアリティ文字列。まだ決まっていない（データ入力前の）印刷違いは省略できる */
  rarity?: string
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
  /** ライバーのみ。0〜7 */
  level?: number
  /** ライバーのみ */
  power?: number
  /** カード自身の色 */
  colors: Color[]
  /** トリガーとして使える色。無ければ空配列。v1では絞り込み・強調表示に使わず、データとして持つだけ（v2の対戦機能向け。2026-12-07） */
  triggerColors: Color[]
  /** #を付けずに保存する */
  tags: string[]
  /** 【限定】の条件。無ければ null */
  limited: Limited | null
  /** IRIS ONE 対象か */
  irisOne: boolean
  /** キーワード能力（例: ["ブロッカー"]） */
  keywords: string[]
  /** 効果テキスト。【】付きの決まった表記のまま保存する */
  text: string
  /** 関連するライバーの名前（カード番号ではない）。ライバー以外の種類のカードにも持たせられる */
  relatedLivers: string[]
  /** 収録されている商品（弾）コード */
  products: string[]
  /** 別の弾での再録元がある場合のみ、そのカード番号 */
  reprintOf?: string
  /** 印刷違いの一覧（最低1件） */
  printings: Printing[]
  /** 要確認の印。入力時に自信が無い箇所がある場合のみ持つ。無ければ undefined */
  check?: {
    /** 要確認かどうか */
    uncertain: boolean
    /** 何が不確かかのメモ */
    memo: string
  }
}
