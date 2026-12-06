// 入力ページ専用の型。カード本体の型は本体アプリ（src/types/card.ts）をそのまま使う
export type { Card, CardClass, CardType, Color, Limited, Printing, PrintingKind } from '../../../src/types/card'

/** 要確認の印とメモ（カードごと。private-data/products/<商品コード>/input-status.json） */
export interface InputStatus {
  needsReview: boolean
  memo: string
}

/** ライバー名の候補（カードの名前欄・関わるライバー欄で共通に使う） */
export interface LiverCandidate {
  name: string
  nameKana: string
}

/** 効果テキストに挿入する【】テンプレート。kind: 'trigger' だけ色を選んでから挿入する */
export interface BracketTemplate {
  label: string
  kind: 'fixed' | 'trigger'
}

export interface Candidates {
  livers: LiverCandidate[]
  tags: string[]
  bracketTemplates: BracketTemplate[]
}

export interface ProductSummary {
  code: string
  name: string
  releaseDate: string
  totalCards: number
  enteredCount: number
  needsReviewCount: number
}

export interface ProductDetail {
  code: string
  name: string
  releaseDate: string
  cards: import('../../../src/types/card').Card[]
  status: Record<string, InputStatus>
}

/** 「本番に反映」の結果。tools/card-input/server/deploy.ts の DeployResult と対応する */
export interface DeployResult {
  version: string
  products: { id: string; name: string; cardCount: number }[]
  committed: boolean
  pushed: boolean
}
