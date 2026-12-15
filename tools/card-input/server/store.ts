// private-data/ の読み書き（カード入力ページのAPIが使う）。
// private-data/ 自体は .gitignore で除外されており、公開リポジトリには入らない。
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import type {
  BracketTemplate,
  Candidates,
  Card,
  CardClass,
  CardType,
  Color,
  InputStatus,
  LiverCandidate,
  Printing,
  PrintingKind,
  ProductDetail,
  ProductSummary,
} from '../src/types'
import { isCardEntered } from '../src/lib/cardStatus.ts'

const HERE = fileURLToPath(new URL('.', import.meta.url))
export const REPO_ROOT = path.resolve(HERE, '..', '..', '..')
export const PRIVATE_DATA_ROOT = process.env.NIJITOOL_INPUT_DATA_ROOT
  ? path.resolve(process.env.NIJITOOL_INPUT_DATA_ROOT)
  : path.join(REPO_ROOT, 'private-data')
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

function productJsonFile(code: string): string {
  return path.join(PRODUCTS_ROOT, code, 'product.json')
}

function imagesDir(code: string): string {
  return path.join(PRODUCTS_ROOT, code, 'images')
}

// scripts/import-raw-images.ts と揃える（小200px・大600px、WebP品質85）
const IMAGE_SMALL_WIDTH = 200
const IMAGE_LARGE_WIDTH = 600

/** 印刷違いの種類→ファイル名に付ける印。通常版は印を付けない（scripts/import-raw-images.ts と同じ規則） */
const PRINTING_KIND_SUFFIX: Record<PrintingKind, string | null> = {
  normal: null,
  parallel: 'P',
  special: 'S1',
  specialSigned: 'S2',
}

/** printings配列内の並び順（通常版を先頭にする） */
const PRINTING_KIND_ORDER: Record<PrintingKind, number> = {
  normal: 0,
  parallel: 1,
  special: 2,
  specialSigned: 3,
}

/** カラーカードの名前・読み仮名を自動で作るための表。src/lib/cardLabels.ts の COLOR_LABEL / COLOR_NAME_KANA と揃えて書き換えること */
const COLOR_CARD_NAME: Record<Color, string> = { R: '赤', O: '橙', Y: '黄', G: '緑', B: '青', I: '藍', V: '紫' }
const COLOR_CARD_NAME_KANA: Record<Color, string> = {
  R: 'あか',
  O: 'だいだい',
  Y: 'き',
  G: 'みどり',
  B: 'あお',
  I: 'あい',
  V: 'むらさき',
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

/** 新しい商品（弾）をprivate-data/products/配下に作る（カード0枚の状態）。既にあるコードなら拒否する */
export async function createProduct(code: string, name: string, releaseDate: string): Promise<void> {
  assertSafeSegment(code)
  if (existsSync(productJsonFile(code))) {
    throw new Error(`既にある商品コードです: ${code}`)
  }
  await writeJson(productJsonFile(code), { name, releaseDate })
  await writeJson(cardsFile(code), [])
}

/** 既にある商品の名前・発売日を書き換える */
export async function updateProductMeta(code: string, name: string, releaseDate: string): Promise<void> {
  assertSafeSegment(code)
  if (!existsSync(productJsonFile(code))) {
    throw new Error(`商品が見つかりません: ${code}`)
  }
  await writeJson(productJsonFile(code), { name, releaseDate })
}

/**
 * 商品のパッケージ画像（商品選択タイルのカバー画像）を、小・大のWebPに変換して保存する。
 * 本番反映時はscripts/lib/encrypt-all.tsの`loadCover`がこの2ファイルをそのまま読む
 */
export async function writeCoverImage(code: string, imageBuffer: Buffer): Promise<void> {
  assertSafeSegment(code)
  if (!existsSync(productJsonFile(code))) {
    throw new Error(`商品が見つかりません: ${code}`)
  }
  const dir = path.join(PRODUCTS_ROOT, code)
  await mkdir(dir, { recursive: true })
  const [small, large] = await Promise.all([
    sharp(imageBuffer).resize({ width: IMAGE_SMALL_WIDTH }).webp({ quality: 85 }).toBuffer(),
    sharp(imageBuffer).resize({ width: IMAGE_LARGE_WIDTH }).webp({ quality: 85 }).toBuffer(),
  ])
  await writeFile(path.join(dir, 'cover-small.webp'), small)
  await writeFile(path.join(dir, 'cover-large.webp'), large)
}

/** 画面のプレビュー用に、今設定されているパッケージ画像（大）のファイルパスを返す。無ければnull */
export async function coverImageFile(code: string): Promise<string | null> {
  assertSafeSegment(code)
  const file = path.join(PRODUCTS_ROOT, code, 'cover-large.webp')
  try {
    await stat(file)
    return file
  } catch {
    return null
  }
}

const pendingWrites = new Map<string, Promise<void>>()

export async function writeCard(code: string, card: Card, previous?: Card): Promise<void> {
  const running = pendingWrites.get(code) ?? Promise.resolve()
  const next = running.catch(() => {}).then(() => saveCardVersion(code, card, previous))
  pendingWrites.set(code, next)
  try {
    await next
  } finally {
    if (pendingWrites.get(code) === next) pendingWrites.delete(code)
  }
}

async function saveCardVersion(code: string, card: Card, previous?: Card) {
  assertSafeSegment(code)
  const file = cardsFile(code)
  const cards = await readJson<Card[]>(file, [])
  const index = cards.findIndex((existing) => existing.id === card.id)
  if (index === -1) {
    throw new Error(`カードが見つかりません: ${card.id}`)
  }
  const current = cards[index]
  // 印刷違いの追加は画像を選んだ時点で保存されるため、同じ追加分を許容する。
  const sameContent = (a: Card, b: Card) => JSON.stringify({ ...a, printings: [] }) === JSON.stringify({ ...b, printings: [] })
  const changedPrintings = current.printings.some(printing => {
    const before = previous?.printings.find(item => item.printingId === printing.printingId)
    return before ? JSON.stringify(before) !== JSON.stringify(printing) : !card.printings.some(item => item.printingId === printing.printingId)
  })
  if (previous && (!sameContent(current, previous) || changedPrintings) && JSON.stringify(current) !== JSON.stringify(card)) {
    throw new Error('別の作業でカードが更新されました。入力内容を控えてから再読み込みしてください。')
  }
  if (current.battle && JSON.stringify(current.battle) !== JSON.stringify(card.battle)) {
    const dir = path.join(INPUT_DATA_ROOT, 'battle-history', code)
    await writeJson(path.join(dir, Date.now() + '-' + crypto.randomUUID() + '.json'), {
      id: current.id, battle: current.battle, text: current.text,
    })
  }
  cards[index] = card
  const temporary = file + '.' + crypto.randomUUID() + '.tmp'
  await writeJson(temporary, cards)
  await rename(temporary, file)
}

export async function writeStatus(code: string, cardId: string, value: InputStatus): Promise<void> {
  assertSafeSegment(code)
  const file = statusFile(code)
  const status = await readJson<Record<string, InputStatus>>(file, {})
  status[cardId] = value
  await writeJson(file, status)
}

/**
 * 間違えて登録したカードを取り消す。cards.jsonからカードを消し、入力済みの画像(印刷違いごとの小・大)と
 * 要確認・メモ(input-status.json)も合わせて消す。カードが見つからなければ何もしない
 */
export async function deleteCard(code: string, cardId: string): Promise<void> {
  assertSafeSegment(code)
  assertSafeSegment(cardId)

  const file = cardsFile(code)
  const cards = await readJson<Card[]>(file, [])
  const card = cards.find((c) => c.id === cardId)
  if (!card) {
    throw new Error(`カードが見つかりません: ${cardId}`)
  }
  await writeJson(file, cards.filter((c) => c.id !== cardId))

  const statusFileName = statusFile(code)
  const status = await readJson<Record<string, InputStatus>>(statusFileName, {})
  if (cardId in status) {
    delete status[cardId]
    await writeJson(statusFileName, status)
  }

  const dir = imagesDir(code)
  for (const printing of card.printings) {
    for (const suffix of ['small', 'large']) {
      const imageFile = path.join(dir, `${printing.printingId}-${suffix}.webp`)
      if (existsSync(imageFile)) {
        await rm(imageFile)
      }
    }
  }
}

/**
 * 画面からアップロードされた画像1枚を、命名規則どおりのファイル名でWebP（小・大）に変換して保存し、
 * 対象カードが `cards.json` に無ければ骨組みとして新規作成、あれば印刷違いを追加・更新する。
 * `scripts/import-raw-images.ts`（フォルダに置いた画像をまとめて取り込む）の1枚版。
 */
export async function addCardImage(
  code: string,
  params: { cardId: string; type: CardType; classes: CardClass[]; printingKind: PrintingKind; imageBuffer: Buffer },
): Promise<{ cardId: string; created: boolean }> {
  assertSafeSegment(code)
  assertSafeSegment(params.cardId)
  if (!/^NJ-[A-Za-z0-9]+-\d{3}$/.test(params.cardId)) {
    throw new Error(`カード番号の形式が正しくありません（例: NJ-BP01-045）: ${params.cardId}`)
  }
  if (!params.cardId.includes(code)) {
    throw new Error(`商品コードとカード番号が食い違っています: ${code} / ${params.cardId}`)
  }

  const suffix = PRINTING_KIND_SUFFIX[params.printingKind]
  const printingId = suffix ? `${params.cardId}-${suffix}` : params.cardId

  const dir = imagesDir(code)
  await mkdir(dir, { recursive: true })
  const [small, large] = await Promise.all([
    sharp(params.imageBuffer).resize({ width: IMAGE_SMALL_WIDTH }).webp({ quality: 85 }).toBuffer(),
    sharp(params.imageBuffer).resize({ width: IMAGE_LARGE_WIDTH }).webp({ quality: 85 }).toBuffer(),
  ])
  await writeFile(path.join(dir, `${printingId}-small.webp`), small)
  await writeFile(path.join(dir, `${printingId}-large.webp`), large)

  const file = cardsFile(code)
  const cards = await readJson<Card[]>(file, [])
  const index = cards.findIndex((c) => c.id === params.cardId)
  const created = index === -1
  const newPrinting: Printing = { printingId, kind: params.printingKind, image: printingId }

  if (created) {
    cards.push({
      id: params.cardId,
      name: '',
      nameKana: '',
      type: params.type,
      classes: params.classes,
      colors: [],
      triggerColors: [],
      tags: [],
      limited: null,
      irisOne: false,
      keywords: [],
      text: '',
      relatedLivers: [],
      products: [code],
      printings: [newPrinting],
    })
  } else {
    const existing = cards[index]
    const existingPrinting = existing.printings.find((p) => p.printingId === printingId)
    const printings = existingPrinting
      ? existing.printings.map((p) => (p.printingId === printingId ? { ...newPrinting, rarity: p.rarity } : p))
      : [...existing.printings, newPrinting].sort(
          (a, b) => PRINTING_KIND_ORDER[a.kind ?? 'normal'] - PRINTING_KIND_ORDER[b.kind ?? 'normal'],
        )
    cards[index] = {
      ...existing,
      type: params.type,
      classes: params.classes,
      products: existing.products.includes(code) ? existing.products : [...existing.products, code],
      printings,
    }
  }

  cards.sort((a, b) => a.id.localeCompare(b.id))
  await writeJson(file, cards)

  if (!existsSync(productJsonFile(code))) {
    await writeJson(productJsonFile(code), { name: `（仮）${code}`, releaseDate: '2026-01-01' })
  }

  return { cardId: params.cardId, created }
}

/**
 * カラーカード専用のイラスト追加。`addCardImage`のカラーカード版で、クラス・種類の入力が要らない代わりに
 * イラスト違いを「種類」ではなく連番（1,2,3…）で管理する（2026-12-09追加。カラーカードは今後イラスト違いが
 * 多数出る想定のため、パラレル等の固定の種類分けでは足りないと判断した）。
 * `printingId`を指定すればその番号の画像を差し替え、省略すれば次の連番で新規追加する
 */
export async function addColorCardImage(
  code: string,
  params: { cardId: string; color: Color; imageBuffer: Buffer; printingId?: string },
): Promise<{ cardId: string; printingId: string; created: boolean }> {
  assertSafeSegment(code)
  assertSafeSegment(params.cardId)
  if (!/^NJ-[A-Za-z0-9]+-\d{3}$/.test(params.cardId)) {
    throw new Error(`カード番号の形式が正しくありません（例: NJ-BP01-045）: ${params.cardId}`)
  }
  if (!params.cardId.includes(code)) {
    throw new Error(`商品コードとカード番号が食い違っています: ${code} / ${params.cardId}`)
  }

  const file = cardsFile(code)
  const cards = await readJson<Card[]>(file, [])
  const index = cards.findIndex((c) => c.id === params.cardId)
  const created = index === -1
  const existing = created ? null : cards[index]

  const sequence = (existing?.printings.length ?? 0) + 1
  const printingId = params.printingId ?? (sequence === 1 ? params.cardId : `${params.cardId}-${sequence}`)
  assertSafeSegment(printingId)

  const dir = imagesDir(code)
  await mkdir(dir, { recursive: true })
  const [small, large] = await Promise.all([
    sharp(params.imageBuffer).resize({ width: IMAGE_SMALL_WIDTH }).webp({ quality: 85 }).toBuffer(),
    sharp(params.imageBuffer).resize({ width: IMAGE_LARGE_WIDTH }).webp({ quality: 85 }).toBuffer(),
  ])
  await writeFile(path.join(dir, `${printingId}-small.webp`), small)
  await writeFile(path.join(dir, `${printingId}-large.webp`), large)

  if (created) {
    const newPrinting: Printing = { printingId, sequence: 1, image: printingId }
    cards.push({
      id: params.cardId,
      name: COLOR_CARD_NAME[params.color],
      nameKana: COLOR_CARD_NAME_KANA[params.color],
      type: 'color',
      classes: [],
      colors: [params.color],
      triggerColors: [],
      tags: [],
      limited: null,
      irisOne: false,
      keywords: [],
      text: '',
      relatedLivers: [],
      products: [code],
      printings: [newPrinting],
    })
  } else {
    const existingPrinting = existing!.printings.find((p) => p.printingId === printingId)
    const printingSequence = existingPrinting?.sequence ?? sequence
    const newPrinting: Printing = { printingId, sequence: printingSequence, image: printingId }
    const printings = existingPrinting
      ? existing!.printings.map((p) => (p.printingId === printingId ? { ...newPrinting, rarity: p.rarity } : p))
      : [...existing!.printings, newPrinting]
    cards[index] = {
      ...existing!,
      products: existing!.products.includes(code) ? existing!.products : [...existing!.products, code],
      printings,
    }
  }

  cards.sort((a, b) => a.id.localeCompare(b.id))
  await writeJson(file, cards)

  if (!existsSync(productJsonFile(code))) {
    await writeJson(productJsonFile(code), { name: `（仮）${code}`, releaseDate: '2026-01-01' })
  }

  return { cardId: params.cardId, printingId, created }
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
