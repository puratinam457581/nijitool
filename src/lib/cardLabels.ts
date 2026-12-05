// カードの種類・クラス・色などの表示用ラベル（複数のコンポーネントで共通に使う）
import type { Card, CardClass, Color } from '../types/card'

export const TYPE_LABEL: Record<Card['type'], string> = {
  liver: 'リバー',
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

export const COLOR_LABEL: Record<Color, string> = {
  R: '赤',
  O: '橙',
  Y: '黄',
  G: '緑',
  B: '青',
  I: '藍',
  V: '紫',
}
