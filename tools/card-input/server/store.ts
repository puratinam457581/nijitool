// private-data/ の読み書き（カード入力ページのAPIが使う）。
// private-data/ 自体は .gitignore で除外されており、公開リポジトリには入らない。
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BracketTemplate, Candidates, Card, InputStatus, LiverCandidate, ProductDetail, ProductSummary } from '../src/types'
import { isCardEntered } from '../src/lib/cardStatus.ts'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const REPO_ROOT = path.resolve(HERE, '..', '..', '..')
export const PRIVATE_DATA_ROOT = path.join(REPO_ROOT, 'private-data')
export const PRODUCTS_ROOT = path.join(PRIVATE_DATA_ROOT, 'products')
export const INPUT_DATA_ROOT = path.join(PRIVATE_DATA_ROOT, 'input-data')

const LIVERS_FILE = path.join(INPUT_DATA_ROOT, 'livers.json')
const TAGS_FILE = path.join(INPUT_DATA_ROOT, 'tags.json')
const BRACKET_TEMPLATES_FILE = path.join(INPUT_DATA_ROOT, 'bracket-templates.json')

// 本物の書き方（登場時・起動メイン・常時・トリガー・ブロッカー・カラーコール成功時・バトル勝利時・1ターンに1回）を元にした初期候補。
// 残りは画面から増やしていく
const DEFAULT_BRACKET_TEMPLATES: BracketTemplate[] = [
  { label: '登場時', kind: 'fixed' },
  { label: '起動メイン', kind: 'fixed' },
  { label: '常時', kind: 'fixed' },
  { label: 'トリガー', kind: 'trigger' },
  { label: 'ブロッカー', kind: 'fixed' },
  { label: 'カラーコール成功時', kind: 'fixed' },
  { label: 'バトル勝利時', kind: 'fixed' },
  { label: '1ターンに1回', kind: 'fixed' },
]

/** URLの一部に使う文字列を確認する（パストラバーサル防止）。商品コード・カード番号・印刷違いIDに使う */
export function assertSafeSegment(segment: string): void {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new Error(`使えない文字が含まれています: ${segment}`)
  }
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  if (!existsSync(file)) return fallback
  return JSON.parse(await readFile(file, 'utf-8')) as T
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(value, null, 2) + '\n')
}

function cardsFile(code: string): string {
  return path.join(PRODUCTS_ROOT, code, 'cards.json')
}

function statusFile(code: string): string {
  return path.join(PRODUCTS_ROOT, code, 'input-status.json')
}

export async function listProductCodes(): Promise<string[]> {
  if (!existsSync(PRODUCTS_ROOT)) return []
  const entries = await readdir(PRODUCTS_ROOT, { withFileTypes: true })
  const codes = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  codes.sort((a, b) => a.localeCompare(b))
  return codes
}

export async function readProductSummary(code: string): Promise<ProductSummary> {
  assertSafeSegment(code)
  const productJson = await readJson<{ name: string; releaseDate: string }>(
    path.join(PRODUCTS_ROOT, code, 'product.json'),
    { name: code, releaseDate: '' },
  )
  const cards = await readJson<Card[]>(cardsFile(code), [])
  const status = await readJson<Record<string, InputStatus>>(statusFile(code), {})
  const enteredCount = cards.filter((card) => isCardEntered(card)).length
  const needsReviewCount = cards.filter((card) => status[card.id]?.needsReview).length
  return {
    code,
    name: productJson.name,
    releaseDate: productJson.releaseDate,
    totalCards: cards.length,
    enteredCount,
    needsReviewCount,
  }
}

export async function readProductDetail(code: string): Promise<ProductDetail> {
  assertSafeSegment(code)
  const productJson = await readJson<{ name: string; releaseDate: string }>(
    path.join(PRODUCTS_ROOT, code, 'product.json'),
    { name: code, releaseDate: '' },
  )
  const cards = await readJson<Card[]>(cardsFile(code), [])
  const status = await readJson<Record<string, InputStatus>>(statusFile(code), {})
  return { code, name: productJson.name, releaseDate: productJson.releaseDate, cards, status }
}

export async function writeCard(code: string, card: Card): Promise<void> {
  assertSafeSegment(code)
  const file = cardsFile(code)
  const cards = await readJson<Card[]>(file, [])
  const index = cards.findIndex((existing) => existing.id === card.id)
  if (index === -1) {
    throw new Error(`カードが見つかりません: ${card.id}`)
  }
  cards[index] = card
  await writeJson(file, cards)
}

export async function writeStatus(code: string, cardId: string, value: InputStatus): Promise<void> {
  assertSafeSegment(code)
  const file = statusFile(code)
  const status = await readJson<Record<string, InputStatus>>(file, {})
  status[cardId] = value
  await writeJson(file, status)
}

export async function readCandidates(): Promise<Candidates> {
  const livers = await readJson<LiverCandidate[]>(LIVERS_FILE, [])
  const tags = await readJson<string[]>(TAGS_FILE, [])
  const bracketTemplates = await readJson<BracketTemplate[]>(BRACKET_TEMPLATES_FILE, DEFAULT_BRACKET_TEMPLATES)
  if (!existsSync(BRACKET_TEMPLATES_FILE)) {
    await writeJson(BRACKET_TEMPLATES_FILE, DEFAULT_BRACKET_TEMPLATES)
  }
  return { livers, tags, bracketTemplates }
}

function normalizeForCompare(value: string): string {
  return value.normalize('NFKC').trim()
}

export async function addLiverCandidate(candidate: LiverCandidate): Promise<LiverCandidate[]> {
  const livers = await readJson<LiverCandidate[]>(LIVERS_FILE, [])
  const exists = livers.some((item) => normalizeForCompare(item.name) === normalizeForCompare(candidate.name))
  if (!exists && candidate.name.trim()) {
    livers.push({ name: candidate.name.trim(), nameKana: candidate.nameKana.trim() })
    livers.sort((a, b) => a.nameKana.localeCompare(b.nameKana, 'ja'))
    await writeJson(LIVERS_FILE, livers)
  }
  return livers
}

/** 同じ名前を持つ既存カード（商品をまたいで探す）のタグを返す。見つからなければ null */
export async function findTagsForName(name: string): Promise<string[] | null> {
  const normalized = normalizeForCompare(name)
  if (!normalized) return null
  const codes = await listProductCodes()
  for (const code of codes) {
    const cards = await readJson<Card[]>(cardsFile(code), [])
    const match = cards.find((c) => c.tags.length > 0 && normalizeForCompare(c.name) === normalized)
    if (match) return match.tags
  }
  return null
}

export async function addTagCandidate(tag: string): Promise<string[]> {
  const tags = await readJson<string[]>(TAGS_FILE, [])
  const exists = tags.some((item) => normalizeForCompare(item) === normalizeForCompare(tag))
  if (!exists && tag.trim()) {
    tags.push(tag.trim())
    tags.sort((a, b) => a.localeCompare(b, 'ja'))
    await writeJson(TAGS_FILE, tags)
  }
  return tags
}

export async function addBracketTemplate(template: BracketTemplate): Promise<BracketTemplate[]> {
  const templates = await readJson<BracketTemplate[]>(BRACKET_TEMPLATES_FILE, DEFAULT_BRACKET_TEMPLATES)
  const exists = templates.some((item) => normalizeForCompare(item.label) === normalizeForCompare(template.label))
  if (!exists && template.label.trim()) {
    templates.push({ label: template.label.trim(), kind: template.kind })
    await writeJson(BRACKET_TEMPLATES_FILE, templates)
  }
  return templates
}

export async function removeBracketTemplate(label: string): Promise<BracketTemplate[]> {
  const templates = await readJson<BracketTemplate[]>(BRACKET_TEMPLATES_FILE, DEFAULT_BRACKET_TEMPLATES)
  const next = templates.filter((item) => normalizeForCompare(item.label) !== normalizeForCompare(label))
  await writeJson(BRACKET_TEMPLATES_FILE, next)
  return next
}

export async function rawImageFile(code: string, printingId: string): Promise<string | null> {
  assertSafeSegment(code)
  assertSafeSegment(printingId)
  const file = path.join(PRODUCTS_ROOT, code, 'images', `${printingId}-large.webp`)
  try {
    await stat(file)
    return file
  } catch {
    return null
  }
}
