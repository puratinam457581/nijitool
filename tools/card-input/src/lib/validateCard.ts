// 保存時の自動チェック（docs/仕様_カードデータ.md・CLAUDE.mdの決まりを満たしているか）。
// エラー＝保存できない、注意＝保存はできる
import { parseEffectText } from '../../../../src/lib/effectText.ts'
import type { Card } from '../types'

export interface ValidationIssue {
  field: string
  message: string
}

export interface ValidationResult {
  errors: ValidationIssue[]
  warnings: ValidationIssue[]
}

export interface ValidationContext {
  knownLiverNames: Set<string>
  knownTags: Set<string>
  /** 効果テキストの【】のうち、タイミング・キーワード・トリガー以外（条件・制限）の、決まった書き方の一覧 */
  knownBracketLabels: Set<string>
}

function validateBracketText(text: string, knownBracketLabels: Set<string>): ValidationResult {
  const errors: ValidationIssue[] = []
  const warnings: ValidationIssue[] = []
  const segments = parseEffectText(text)

  for (const segment of segments) {
    if (segment.kind === 'text' && (segment.value.includes('【') || segment.value.includes('】'))) {
      errors.push({ field: 'text', message: '効果テキストの【】が閉じていません' })
    }
    if (segment.kind === 'tag' && segment.category === 'condition' && !knownBracketLabels.has(segment.label)) {
      warnings.push({ field: 'text', message: `テンプレートにない【】の書き方です: 【${segment.label}】` })
    }
  }
  return { errors, warnings }
}

export function validateCard(card: Card, context: ValidationContext): ValidationResult {
  const errors: ValidationIssue[] = []
  const warnings: ValidationIssue[] = []

  if (!card.name.trim()) errors.push({ field: 'name', message: '名前を入力してください' })
  if (!card.nameKana.trim()) errors.push({ field: 'nameKana', message: '読み仮名を入力してください' })

  if (card.type !== 'channel' && card.type !== 'color') {
    if (card.level === undefined) {
      errors.push({ field: 'level', message: 'Lvを入力してください' })
    } else if (!Number.isInteger(card.level) || card.level < 0 || card.level > 7) {
      errors.push({ field: 'level', message: 'Lvは0〜7の整数で入力してください' })
    }
  }

  if (card.type === 'liver') {
    if (card.power === undefined) {
      errors.push({ field: 'power', message: 'パワーを入力してください' })
    } else if (!Number.isInteger(card.power) || card.power < 0) {
      errors.push({ field: 'power', message: 'パワーは0以上の整数で入力してください' })
    }
  }

  if (card.type === 'channel' && card.relatedLivers.length === 0) {
    errors.push({ field: 'relatedLivers', message: '関わるライバー（このチャンネルのライバー名）を入力してください' })
  }

  for (const printing of card.printings) {
    if (!printing.rarity?.trim()) {
      warnings.push({ field: 'printings', message: `${printing.printingId} のレアリティが未入力です` })
    }
  }

  for (const tag of card.tags) {
    if (!context.knownTags.has(tag)) {
      warnings.push({ field: 'tags', message: `候補にないタグです: ${tag}` })
    }
  }

  for (const liverName of card.relatedLivers) {
    if (!context.knownLiverNames.has(liverName)) {
      warnings.push({ field: 'relatedLivers', message: `候補にないライバー名です: ${liverName}` })
    }
  }

  if (card.limited?.kind === 'name' && !context.knownLiverNames.has(card.limited.value)) {
    warnings.push({ field: 'limited', message: `候補にないライバー名です: ${card.limited.value}` })
  }
  if (card.limited?.kind === 'tag' && !context.knownTags.has(card.limited.value)) {
    warnings.push({ field: 'limited', message: `候補にないタグです: ${card.limited.value}` })
  }
  if (card.limited?.kind === 'selfTag' && card.tags.length === 0) {
    warnings.push({ field: 'limited', message: '限定が「同じ#」ですが、このカードにタグが1つもありません' })
  }

  const bracket = validateBracketText(card.text, context.knownBracketLabels)
  errors.push(...bracket.errors)
  warnings.push(...bracket.warnings)

  return { errors, warnings }
}
