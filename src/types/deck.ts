// デッキのデータ型（CLAUDE.md 6-2、CONTENTS.md 5-07）。
// カード名や効果は持たず、カード番号・印刷違い・枚数だけを持つ（カード本体を直してもデッキ側は変わらない）。

/** デッキ内の1種類分のカード */
export interface DeckCardEntry {
  /** カード番号 */
  cardId: string
  /** デッキ内の表示に使う印刷違い（イラスト） */
  printingId: string
  /** 枚数 */
  count: number
}

export interface Deck {
  id: string
  name: string
  memo: string
  /** 選んだチャンネルのカード番号。未選択なら null */
  channelId: string | null
  /** チャンネルカードで選んでいる印刷違い（イラスト）。未選択・古いデッキ（この項目が無い）なら通常版扱い */
  channelPrintingId?: string | null
  /** 入れた順（並べ替えボタンを押すまではこの順で表示する） */
  cards: DeckCardEntry[]
  createdAt: string
  updatedAt: string
  /** お気に入りのときだけ持つ。一覧で常に上に並ぶ */
  favorite?: boolean
}
