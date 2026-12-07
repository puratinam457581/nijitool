// カードの種類・クラス・色などの表示用ラベル（複数のコンポーネントで共通に使う）
import type { Card, CardClass, Color, Printing, PrintingKind } from '../types/card'

export const TYPE_LABEL: Record<Card['type'], string> = {
  liver: 'ライバー',
  event: 'イベント',
  stage: 'ステージ',
  channel: 'チャンネル',
}

export const CLASS_LABEL: Record<CardClass, string> = {
  sol: 'ソル',
  luna: 'ルナ',
  comet: 'コメット',
  stella: 'ステラ',
}

/** クラスのアイコン画像のファイル名（public/class-icons/、自作で公式画像ではないため暗号化不要） */
export const CLASS_ICON_FILE: Record<CardClass, string> = {
  sol: 'sol.png',
  luna: 'luna.png',
  comet: 'comet.png',
  stella: 'stella.png',
}

/** クラスのアイコン画像のURL（`${import.meta.env.BASE_URL}`を付けて参照） */
export function classIconUrl(cardClass: CardClass): string {
  return `${import.meta.env.BASE_URL}class-icons/${CLASS_ICON_FILE[cardClass]}`
}

export const COLOR_LABEL: Record<Color, string> = {
  R: '赤',
  O: '橙',
  Y: '黄',
  G: '緑',
  B: '青',
  I: '藍',
  V: '紫',
}

export const PRINTING_KIND_LABEL: Record<PrintingKind, string> = {
  normal: '通常',
  parallel: 'パラレル',
  special: '特別イラスト',
  specialSigned: '特別イラスト＋サイン',
}

/** 印刷違いの表示用の短い文字列。レアリティが決まっていれば優先し、無ければ版の種類を出す */
export function printingDisplayLabel(printing: Printing): string {
  return printing.rarity ?? PRINTING_KIND_LABEL[printing.kind ?? 'normal']
}

/** カード画像のCSS aspect-ratio用の値。チャンネルだけ実物が横長なので縦横を入れ替える */
export function cardAspectRatio(type: Card['type']): string {
  return type === 'channel' ? '88 / 63' : '63 / 88'
}
