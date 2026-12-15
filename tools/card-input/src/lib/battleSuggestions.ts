import { battleStatus, type BattleDefinition, type Step } from '../../../../src/lib/battle/definition.ts'
import type { Card } from '../types'

function normalized(text: string) {
  return text.normalize('NFKC').replace(/\s+/g, '')
}

export function effectSource(card: Card) {
  return JSON.stringify([card.type, card.name, normalized(card.text), card.tags, card.colors, card.triggerColors, card.keywords])
}

export function pendingEffect(card: Card) {
  return card.type !== 'color' && ['missing', 'ruling'].includes(battleStatus(card))
}

export function revision(card: Card) {
  // 一覧をコピーした後の再編集を見分けるための識別子。
  let hash = 2166136261
  for (const char of JSON.stringify(card)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  }
  return (hash >>> 0).toString(16)
}

function adjustCount(original: string, target: string, definition: BattleDefinition) {
  const pattern = /(?:上から|カードを?|ライバーを?)(\d+)枚/g
  const before = [...original.matchAll(pattern)]
  const after = [...target.matchAll(pattern)]
  if (before.length !== after.length || original.replace(pattern, '#') !== target.replace(pattern, '#')) return
  const changes = before.flatMap((match, index) => match[1] === after[index][1] ? [] : [{ match, next: after[index] }])
  if (changes.length !== 1) return
  const { match, next } = changes[0]
  const prefix = match[0].split(/\d/)[0]
  if (!next[0].startsWith(prefix)) return
  const kind = prefix === '上から' ? 'look' : 'draw'
  if (kind === 'draw' && !/^枚(?:を)?引/.test(target.slice(next.index! + next[0].length - 1))) return
  const steps: Step[] = definition.effects.flatMap(effect => effect.steps)
  const candidates = steps.filter(step => step.kind === kind && step.count === Number(match[1]))
  const step = candidates[0]
  const value = Number(next[1])
  if (candidates.length !== 1 || !step || (step.kind !== 'look' && step.kind !== 'draw') || value < 1 || value > 50) return
  step.count = value
  return (kind === 'look' ? '見る枚数' : '引く枚数') + ' ' + match[1] + ' → ' + value
}

export function suggestions(card: Card, catalog: Card[]) {
  const target = normalized(card.text)
  if (!target) return []
  const tokens = new Set(Array.from(target.slice(1), (_, i) => target.slice(i, i + 2)))
  return catalog.flatMap(source => {
    if (source.id === card.id || source.type !== card.type || !source.battle || battleStatus(source) !== 'ready') return []
    const text = normalized(source.text)
    if (!text) return []
    const definition = structuredClone(source.battle)
    delete definition.note
    const exact = text === target
    const change = exact ? '' : adjustCount(text, target, definition)
    const common = [...tokens].filter(token => text.includes(token)).length
    const fragment = target.includes(text) && text.length >= 8
    const score = exact ? 3 : change ? 2 : fragment ? 1.5 : common / Math.max(tokens.size, text.length - 1)
    if (score < 0.38) return []
    definition.status = 'missing'
    const reason = exact ? '本文一致' : change || (fragment ? '一部の効果が一致' : '類似する効果・条件を確認')
    return [{ source, definition, score, reason, fragment: fragment && !exact }]
  }).sort((a, b) => b.score - a.score).slice(0, 3)
}
