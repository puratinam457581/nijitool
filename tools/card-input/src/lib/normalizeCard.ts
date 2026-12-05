// 保存前の自動整形（全角/半角・空白のゆれをそろえる）。CLAUDE.md「小さく進める」の方針どおり、
// ここでは整形だけを行い、間違いの判定は validateCard.ts に分ける
import type { Card } from '../types'

const KATAKANA_TO_HIRAGANA_OFFSET = 0x60

/** 全角カタカナ→ひらがな（読み仮名の入力ゆれをそろえる）。長音符「ー」等、ひらがなに対応がない文字はそのまま */
function toHiragana(value: string): string {
  return value.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - KATAKANA_TO_HIRAGANA_OFFSET))
}

/** 全角英数字・全角スペースなどを半角に（NFKC）。通常の全角かな・漢字・記号は変化しない */
function foldWidth(value: string): string {
  return value.normalize('NFKC')
}

function cleanLine(value: string): string {
  return foldWidth(value).trim()
}

export function normalizeCard(card: Card): Card {
  return {
    ...card,
    name: cleanLine(card.name),
    nameKana: toHiragana(cleanLine(card.nameKana)),
    tags: card.tags.map(cleanLine).filter((tag) => tag !== ''),
    keywords: card.keywords.map(cleanLine).filter((keyword) => keyword !== ''),
    relatedLivers: card.relatedLivers.map(cleanLine).filter((name) => name !== ''),
    text: foldWidth(card.text).trim(),
    limited: card.limited ? { kind: card.limited.kind, value: cleanLine(card.limited.value) } : null,
    reprintOf: card.reprintOf ? cleanLine(card.reprintOf) : card.reprintOf,
    printings: card.printings.map((printing) => ({
      ...printing,
      rarity: printing.rarity !== undefined ? cleanLine(printing.rarity) : printing.rarity,
    })),
  }
}

/** Lv・パワーの入力欄用：全角数字を含む文字列を数値にする。数値にできなければ undefined */
export function parseNumberInput(text: string): number | undefined {
  const normalized = text.normalize('NFKC').trim()
  if (normalized === '') return undefined
  if (!/^\d+$/.test(normalized)) return undefined
  return Number.parseInt(normalized, 10)
}
