// 効果テキストの【】をラベル表示用に分解する（DESIGN.md 5-2「効果テキストの【】」）
import type { Color } from '../types/card'

export type EffectSegment =
  | { kind: 'text'; value: string }
  | { kind: 'tag'; category: 'timing' | 'condition' | 'trigger' | 'keyword'; raw: string; label: string; colors?: Color[] }

const TIMING_TAGS = new Set(['登場時', '起動', '起動メイン', '常時'])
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

export type HashtagSegment = { kind: 'text'; value: string } | { kind: 'hashtag'; tag: string }

/**
 * 本文中の「#タグ名」を見つけて分解する（実在するタグ名の一覧 knownTags と照らし合わせる）。
 * 「#」の直後から一番長く一致するタグ名までを切り出す（例: 「#お嬢様か」→タグ名は「お嬢様」、「か」は普通の文章）。
 * 一致するタグ名が無い「#」はそのまま文章として扱う。
 */
export function splitHashtags(text: string, knownTags: Set<string>): HashtagSegment[] {
  if (knownTags.size === 0 || !text.includes('#')) return [{ kind: 'text', value: text }]

  const sortedTags = [...knownTags].sort((a, b) => b.length - a.length)
  const segments: HashtagSegment[] = []
  let buffer = ''
  let i = 0

  while (i < text.length) {
    if (text[i] === '#') {
      const rest = text.slice(i + 1)
      const matchedTag = sortedTags.find((tag) => rest.startsWith(tag))
      if (matchedTag) {
        if (buffer) {
          segments.push({ kind: 'text', value: buffer })
          buffer = ''
        }
        segments.push({ kind: 'hashtag', tag: matchedTag })
        i += 1 + matchedTag.length
        continue
      }
    }
    buffer += text[i]
    i += 1
  }

  if (buffer) segments.push({ kind: 'text', value: buffer })
  return segments
}

export type LiverNameSegment = { kind: 'text'; value: string } | { kind: 'liverName'; name: string }

/**
 * 本文中に実在するライバー名（knownLiverNames）がそのまま出てきたら切り出す（#タグと違い目印の文字が無いため、
 * 文章の先頭から1文字ずつ、その位置から始まる一番長いライバー名を探す）。
 */
export function splitLiverNames(text: string, knownLiverNames: Set<string>): LiverNameSegment[] {
  if (knownLiverNames.size === 0) return [{ kind: 'text', value: text }]

  const sortedNames = [...knownLiverNames].sort((a, b) => b.length - a.length)
  const segments: LiverNameSegment[] = []
  let buffer = ''
  let i = 0

  while (i < text.length) {
    const rest = text.slice(i)
    const matchedName = sortedNames.find((name) => rest.startsWith(name))
    if (matchedName) {
      if (buffer) {
        segments.push({ kind: 'text', value: buffer })
        buffer = ''
      }
      segments.push({ kind: 'liverName', name: matchedName })
      i += matchedName.length
      continue
    }
    buffer += text[i]
    i += 1
  }

  if (buffer) segments.push({ kind: 'text', value: buffer })
  return segments
}
