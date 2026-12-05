// 効果テキストの【】をラベル表示用に分解する（DESIGN.md 5-2「効果テキストの【】」）
import type { Color } from '../types/card'

export type EffectSegment =
  | { kind: 'text'; value: string }
  | { kind: 'tag'; category: 'timing' | 'condition' | 'trigger' | 'keyword'; raw: string; label: string; colors?: Color[] }

const TIMING_TAGS = new Set(['登場時', '起動', '常時'])
const KEYWORD_TAGS = new Set(['ブロッカー'])
const TRIGGER_PREFIX = 'トリガー:'

export function parseEffectText(text: string): EffectSegment[] {
  const segments: EffectSegment[] = []
  const regex = /【([^】]*)】/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text))) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', value: text.slice(lastIndex, match.index) })
    }

    const raw = match[0]
    const inner = match[1]

    if (inner.startsWith(TRIGGER_PREFIX)) {
      const colors = inner.slice(TRIGGER_PREFIX.length).split('/') as Color[]
      segments.push({ kind: 'tag', category: 'trigger', raw, label: 'トリガー', colors })
    } else if (TIMING_TAGS.has(inner)) {
      segments.push({ kind: 'tag', category: 'timing', raw, label: inner })
    } else if (KEYWORD_TAGS.has(inner)) {
      segments.push({ kind: 'tag', category: 'keyword', raw, label: inner })
    } else {
      // 条件・制限（【限定】【1ターンに1回】など）と、一覧に未登録の【】は同じ見た目
      segments.push({ kind: 'tag', category: 'condition', raw, label: inner })
    }

    lastIndex = match.index + raw.length
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'text', value: text.slice(lastIndex) })
  }

  return segments
}
