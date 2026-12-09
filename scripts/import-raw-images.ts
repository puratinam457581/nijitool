// private-data/raw-images/NIJINANA/ の本物画像から、private-data/products/<商品コード>/ の正式な形
// （docs/仕様_暗号化.md 7章）を組み立てる。npm run encrypt の前段として使う。
//
// フォルダ名（<種類>-<クラス>、チャンネルが複数クラスを持つ場合は<種類>-<クラス1>-<クラス2>...）と
// ファイル名（<商品コード>-<カード番号>[-印刷違いの印].jpg）から、
// 種類・クラス・カード番号・印刷違いの印刷違いID（printingId）・版の種類（kind）を読み取る。
// カラーカードはクラスを持たないため、このスクリプトでは扱わない（カード入力ツールで登録する）。
// 何度でも実行し直せる:
// - 画像は毎回変換し直す
// - cards.json は、画像から分かる printings（kind・printingId・image）だけを作り直し、
//   名前・効果テキストなど他の項目や、すでに決まっている rarity はそのまま残す
// - product.json はまだ無いときだけ仮の内容で作る（名前・発売日は手で直してください）
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import type { Card, CardClass, CardType, Printing, PrintingKind } from '../src/types/card.ts'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const RAW_ROOT = path.join(ROOT, 'private-data', 'raw-images', 'NIJINANA')
const PRODUCTS_ROOT = path.join(ROOT, 'private-data', 'products')

const SMALL_WIDTH = 200
const LARGE_WIDTH = 600

/** フォルダ名の「クラス」部分→CardClass */
const CLASS_FOLDER_MAP: Record<string, CardClass> = {
  sol: 'sol',
  luna: 'luna',
  comet: 'comet',
  stella: 'stella',
}

const TYPE_FOLDERS: CardType[] = ['liver', 'event', 'stage', 'channel']

/** ファイル名の印刷違いの印→版の種類。印が無ければ通常版 */
const SUFFIX_KIND: Record<string, PrintingKind> = {
  S1: 'special',
  S2: 'specialSigned',
  P: 'parallel',
}

/** printings配列内の並び順（通常版を先頭にする。sort.tsが printings[0] でレアリティ順を判定するため） */
const KIND_ORDER: Record<PrintingKind, number> = {
  normal: 0,
  parallel: 1,
  special: 2,
  specialSigned: 3,
}

/** 例: "BP01-NJ-BP01-061-S2.jpg" → 商品コード BP01・カード番号 NJ-BP01-061・印 S2 */
const FILENAME_PATTERN = /^([A-Za-z0-9]+)-(NJ-[A-Za-z0-9]+-\d+)(?:-(S1|S2|P))?$/

interface DetectedPrinting {
  cardId: string
  type: CardType
  classes: CardClass[]
  printing: Printing
  sourceFile: string
}

async function listJpgFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await listJpgFiles(full)))
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.jpg')) {
      files.push(full)
    }
  }
  return files
}

function parseTypeClass(folderName: string): { type: CardType; classes: CardClass[] } {
  const [typePart, ...classParts] = folderName.split('-')
  if (!TYPE_FOLDERS.includes(typePart as CardType)) {
    throw new Error(`知らない種類のフォルダです: ${folderName}`)
  }
  if (classParts.length === 0) {
    throw new Error(`クラスの無いフォルダです: ${folderName}`)
  }
  const classes = classParts.map((part) => {
    const cardClass = CLASS_FOLDER_MAP[part]
    if (!cardClass) {
      throw new Error(`知らないクラスのフォルダです: ${folderName}`)
    }
    return cardClass
  })
  return { type: typePart as CardType, classes }
}

function parseFileName(fileName: string): { productCode: string; cardId: string; suffix?: string } {
  const base = fileName.replace(/\.jpg$/i, '')
  const match = FILENAME_PATTERN.exec(base)
  if (!match) {
    throw new Error(`知らない形のファイル名です: ${fileName}`)
  }
  const [, productCode, cardId, suffix] = match
  if (!cardId.includes(productCode)) {
    throw new Error(`ファイル名の商品コードとカード番号が食い違っています: ${fileName}`)
  }
  return { productCode, cardId, suffix }
}

async function detectPrintings(): Promise<Map<string, DetectedPrinting[]>> {
  if (!existsSync(RAW_ROOT)) {
    throw new Error(`素材フォルダが見つかりません: ${path.relative(ROOT, RAW_ROOT)}`)
  }
  const files = await listJpgFiles(RAW_ROOT)
  if (files.length === 0) {
    throw new Error(`素材フォルダにJPG画像がありません: ${path.relative(ROOT, RAW_ROOT)}`)
  }

  const byProduct = new Map<string, DetectedPrinting[]>()
  for (const file of files) {
    const folderName = path.basename(path.dirname(file))
    const { type, classes } = parseTypeClass(folderName)
    const { productCode, cardId, suffix } = parseFileName(path.basename(file))

    const kind: PrintingKind = suffix ? SUFFIX_KIND[suffix] : 'normal'
    const printingId = suffix ? `${cardId}-${suffix}` : cardId

    const list = byProduct.get(productCode) ?? []
    list.push({
      cardId,
      type,
      classes,
      printing: { printingId, kind, image: printingId },
      sourceFile: file,
    })
    byProduct.set(productCode, list)
  }
  return byProduct
}

async function loadExistingCards(productCode: string): Promise<Map<string, Card>> {
  const file = path.join(PRODUCTS_ROOT, productCode, 'cards.json')
  if (!existsSync(file)) return new Map()
  const cards = JSON.parse(await readFile(file, 'utf-8')) as Card[]
  return new Map(cards.map((card) => [card.id, card]))
}

function buildSkeletonCard(cardId: string, type: CardType, classes: CardClass[], productCode: string): Card {
  return {
    id: cardId,
    name: '',
    nameKana: '',
    type,
    classes,
    colors: [],
    triggerColors: [],
    tags: [],
    limited: null,
    irisOne: false,
    keywords: [],
    text: '',
    relatedLivers: [],
    products: [productCode],
    printings: [],
  }
}

/** 画像から分かる printings で作り直す。既に rarity が決まっている印刷違いは、その値を残す */
function mergePrintings(existing: Printing[], detected: Printing[]): Printing[] {
  const existingById = new Map(existing.map((printing) => [printing.printingId, printing]))
  return detected.map((printing) => {
    const rarity = existingById.get(printing.printingId)?.rarity
    return rarity === undefined ? printing : { ...printing, rarity }
  })
}

async function convertImage(sourceFile: string, imagesDir: string, printingId: string): Promise<void> {
  const buffer = await readFile(sourceFile)
  const [small, large] = await Promise.all([
    sharp(buffer).resize({ width: SMALL_WIDTH }).webp({ quality: 85 }).toBuffer(),
    sharp(buffer).resize({ width: LARGE_WIDTH }).webp({ quality: 85 }).toBuffer(),
  ])
  await writeFile(path.join(imagesDir, `${printingId}-small.webp`), small)
  await writeFile(path.join(imagesDir, `${printingId}-large.webp`), large)
}

async function processProduct(productCode: string, detected: DetectedPrinting[]) {
  const productDir = path.join(PRODUCTS_ROOT, productCode)
  const imagesDir = path.join(productDir, 'images')
  await mkdir(imagesDir, { recursive: true })

  const cardsById = await loadExistingCards(productCode)

  const byCardId = new Map<string, { type: CardType; classes: CardClass[]; printings: DetectedPrinting[] }>()
  for (const item of detected) {
    const entry = byCardId.get(item.cardId) ?? { type: item.type, classes: item.classes, printings: [] }
    entry.printings.push(item)
    byCardId.set(item.cardId, entry)
  }

  let newCardCount = 0
  let updatedCardCount = 0
  let imageCount = 0

  for (const [cardId, info] of byCardId) {
    const existing = cardsById.get(cardId)
    const base = existing ?? buildSkeletonCard(cardId, info.type, info.classes, productCode)
    const detectedPrintings = info.printings
      .map((item) => item.printing)
      .sort((a, b) => KIND_ORDER[a.kind ?? 'normal'] - KIND_ORDER[b.kind ?? 'normal'])

    const card: Card = {
      ...base,
      type: info.type,
      classes: info.classes,
      products: base.products.includes(productCode) ? base.products : [...base.products, productCode],
      printings: mergePrintings(base.printings, detectedPrintings),
    }
    cardsById.set(cardId, card)
    if (existing) updatedCardCount++
    else newCardCount++

    for (const item of info.printings) {
      await convertImage(item.sourceFile, imagesDir, item.printing.printingId)
      imageCount++
    }
  }

  const cardsArray = Array.from(cardsById.values()).sort((a, b) => a.id.localeCompare(b.id))
  await writeFile(path.join(productDir, 'cards.json'), JSON.stringify(cardsArray, null, 2) + '\n')

  const productJsonPath = path.join(productDir, 'product.json')
  let createdProductJson = false
  if (!existsSync(productJsonPath)) {
    await writeFile(
      productJsonPath,
      JSON.stringify({ name: `（仮）${productCode}`, releaseDate: '2026-01-01' }, null, 2) + '\n',
    )
    createdProductJson = true
  }

  return { newCardCount, updatedCardCount, imageCount, totalCards: cardsArray.length, createdProductJson }
}

async function main() {
  const byProduct = await detectPrintings()
  await mkdir(PRODUCTS_ROOT, { recursive: true })

  console.log(`素材フォルダ: ${path.relative(ROOT, RAW_ROOT)}`)
  for (const [productCode, detected] of Array.from(byProduct.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    const result = await processProduct(productCode, detected)
    console.log(
      `${productCode}: カード${result.totalCards}枚（新規${result.newCardCount}・更新${result.updatedCardCount}）, 画像${result.imageCount}枚` +
        (result.createdProductJson ? '（product.jsonを仮の内容で新規作成。名前・発売日は手で直してください）' : ''),
    )
  }
  console.log('private-data/products/ に書き出しました。名前・Lv・パワー・色・レアリティ・効果テキストなどは、各 cards.json を直接編集して埋めてください。')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
