// デッキ画像（PNG）の書き出し（CONTENTS.md 7-1）。
// Canvasで直接描画し、どの端末で書き出しても同じ大きさ・10×5になるようにする（画面のレイアウトとは別物）。
// 他ツールの書き出し画像の配置は写さず、ここで独自に組んだ配置にする。
// 横長レイアウト: 左にカード群（10×5）、右に詳細情報（Lv分布・色別枚数・デッキコード・QR）を並べる。
// 並び順は、デッキ編成側の並べ替えボタンで確定済みのdeck.cardsの順番をそのまま使う（この画面側の並び順切替は廃止）
import { COLOR_LABEL, TYPE_LABEL } from './cardLabels'
import { colorDistribution, levelDistribution, typeDistribution } from './deckAnalysis'
import { getImageUrl } from './images'
import type { Card, Color } from '../types/card'
import type { Deck, DeckCardEntry } from '../types/deck'

const CANVAS_WIDTH = 1840
const PAD = 48
const HEADER_HEIGHT = 190
const GRID_COLS = 10
const GRID_ROWS = 5
const GRID_GAP = 10
const CARD_RATIO = 63 / 88
/** チャンネルカードは実物が横長なので、縦横を入れ替えた比率で描く */
const CHANNEL_RATIO = 88 / 63
const COLUMN_GAP = 48
const RIGHT_COL_WIDTH = 540
const LEFT_COL_WIDTH = CANVAS_WIDTH - PAD * 2 - COLUMN_GAP - RIGHT_COL_WIDTH
const BOTTOM_PAD = 48

const LEVEL_SECTION_HEIGHT = 190
const COLOR_SECTION_HEIGHT = 310
const CODE_SECTION_HEIGHT = 140
const QR_SIZE = 150
const SECTION_GAP = 28

const COLOR_HEX: Record<Color, string> = {
  R: '#e5333a',
  O: '#f08a24',
  Y: '#f5c518',
  G: '#1ea86b',
  B: '#1e88e5',
  I: '#2f3c9e',
  V: '#8e44ad',
}

const PRIMARY = '#0b2b4c'
const SECONDARY = '#1e88e5'
const TEXT_MAIN = '#0f2238'
const TEXT_MUTED = '#5e6e82'
const BORDER = '#d5e1ee'
const EMPTY_SLOT = '#e3eaf2'
const EMPTY_SLOT_BORDER = '#c3d0de'
const SKY_LIGHT = '#e8f3fd'

const SANS = 'Noto Sans JP'
const DISPLAY = 'Exo 2'

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 日本語は単語区切りが無いため、1文字ずつ測って折り返す簡易版。maxLinesを超える分は末尾を「…」にする */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const chars = [...text]
  const lines: string[] = []
  let current = ''
  let index = 0
  while (index < chars.length) {
    const char = chars[index]
    const next = current + char
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current)
      current = ''
      if (lines.length === maxLines) break
      continue
    }
    current = next
    index++
  }

  if (lines.length < maxLines) {
    if (current) lines.push(current)
    return lines
  }

  if (index < chars.length || current) {
    let last = lines[maxLines - 1] ?? ''
    while (last.length > 0 && ctx.measureText(last + '…').width > maxWidth) {
      last = last.slice(0, -1)
    }
    lines[maxLines - 1] = last + '…'
  }
  return lines
}

function flattenCards(cards: DeckCardEntry[]): DeckCardEntry[] {
  const flat: DeckCardEntry[] = []
  for (const entry of cards) {
    for (let i = 0; i < entry.count; i++) flat.push(entry)
  }
  return flat
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`画像を読み込めませんでした: ${url}`))
    img.src = url
  })
}

function resolvePrintingImage(card: Card | undefined, printingId: string): string {
  return card?.printings.find((p) => p.printingId === printingId)?.image ?? printingId
}

async function loadCardImages(slots: (DeckCardEntry | null)[], cardsById: Map<string, Card>): Promise<Map<string, HTMLImageElement>> {
  const keys = new Set<string>()
  for (const entry of slots) {
    if (!entry) continue
    keys.add(resolvePrintingImage(cardsById.get(entry.cardId), entry.printingId))
  }
  const images = new Map<string, HTMLImageElement>()
  await Promise.all(
    Array.from(keys).map(async (key) => {
      const url = await getImageUrl(key, 'small')
      if (!url) return
      try {
        images.set(key, await loadImage(url))
      } catch {
        // 画像が読み込めないカードは、下の空き枠と同じ描き方にフォールバックする（呼び出し側でimages.get()がundefinedになる）
      }
    }),
  )
  return images
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}

/**
 * デッキ画像（PNG）を描いて返す。50枚ちょうどで描画し、無ければ空き枠、
 * 50枚を超える分（ルール違反で組みかけのとき）は並び順の先頭50枚だけを描く
 */
export async function renderDeckImage(
  deck: Deck,
  channel: Card | null,
  cardsById: Map<string, Card>,
  deckCode: string,
  qrDataUrl: string | null,
): Promise<Blob> {
  await document.fonts.ready

  const flat = flattenCards(deck.cards).slice(0, GRID_COLS * GRID_ROWS)
  const slots: (DeckCardEntry | null)[] = Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => flat[i] ?? null)

  const cellW = (LEFT_COL_WIDTH - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS
  const cellH = cellW / CARD_RATIO
  const gridHeight = cellH * GRID_ROWS + GRID_GAP * (GRID_ROWS - 1)

  const rightContentHeight = LEVEL_SECTION_HEIGHT + SECTION_GAP + COLOR_SECTION_HEIGHT + SECTION_GAP + CODE_SECTION_HEIGHT + SECTION_GAP + QR_SIZE

  const canvasHeight = PAD + HEADER_HEIGHT + Math.max(gridHeight, rightContentHeight) + BOTTOM_PAD

  const [cardImages, channelImage, qrImage] = await Promise.all([
    loadCardImages(slots, cardsById),
    channel ? getImageUrl(channel.printings[0].image, 'small').then((url) => (url ? loadImage(url) : null)) : Promise.resolve(null),
    qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = canvasHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvasの描画に対応していません')

  // 背景
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvasHeight)

  // ヘッダー帯（デッキ名・メモ・種類別の枚数を左、チャンネルを右に）
  ctx.fillStyle = PRIMARY
  ctx.fillRect(0, 0, CANVAS_WIDTH, HEADER_HEIGHT)

  const channelImgW = 230
  const channelImgH = channelImgW / CHANNEL_RATIO
  const channelTextW = 220
  const channelBlockW = channelImgW + 20 + channelTextW
  const headerTextMaxWidth = CANVAS_WIDTH - PAD * 2 - channelBlockW - 40

  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `800 40px "${SANS}"`
  const nameLines = wrapLines(ctx, deck.name || '名前未設定のデッキ', headerTextMaxWidth, 1)
  ctx.fillText(nameLines[0] ?? '', PAD, 64)

  if (deck.memo) {
    ctx.font = `500 20px "${SANS}"`
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    const memoLines = wrapLines(ctx, deck.memo, headerTextMaxWidth, 2)
    memoLines.forEach((line, index) => ctx.fillText(line, PAD, 98 + index * 26))
  }

  // 種類別の枚数（ヘッダー下部に横並び）
  const types = typeDistribution(deck.cards, cardsById)
  ctx.font = `700 15px "${SANS}"`
  let typeX = PAD
  const typeY = HEADER_HEIGHT - 26
  for (const { type, count } of types) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.fillText(`${TYPE_LABEL[type]}`, typeX, typeY)
    const labelW = ctx.measureText(`${TYPE_LABEL[type]}  `).width
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 15px "${DISPLAY}"`
    ctx.fillText(`${count}`, typeX + labelW, typeY)
    typeX += labelW + ctx.measureText(`${count}`).width + 28
    ctx.font = `700 15px "${SANS}"`
  }

  // チャンネル（ヘッダー右側、拡大）
  const channelX = CANVAS_WIDTH - PAD - channelBlockW
  const channelY = (HEADER_HEIGHT - channelImgH) / 2
  if (channelImage) {
    ctx.save()
    roundRectPath(ctx, channelX, channelY, channelImgW, channelImgH, 10)
    ctx.clip()
    ctx.drawImage(channelImage, channelX, channelY, channelImgW, channelImgH)
    ctx.restore()
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    roundRectPath(ctx, channelX, channelY, channelImgW, channelImgH, 10)
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 26px "${SANS}"`
  const channelName = channel ? channel.name : 'チャンネル未選択'
  const channelNameLines = wrapLines(ctx, channelName, channelTextW, 2)
  const channelTextX = channelX + channelImgW + 20
  channelNameLines.forEach((line, index) =>
    ctx.fillText(line, channelTextX, channelY + channelImgH / 2 - (channelNameLines.length - 1) * 15 + index * 30 + 9),
  )

  // 左: 50枚のカード（10×5）
  const gridX = PAD
  const gridY = HEADER_HEIGHT + PAD
  slots.forEach((entry, index) => {
    const col = index % GRID_COLS
    const row = Math.floor(index / GRID_COLS)
    const x = gridX + col * (cellW + GRID_GAP)
    const y = gridY + row * (cellH + GRID_GAP)

    if (!entry) {
      ctx.fillStyle = EMPTY_SLOT
      roundRectPath(ctx, x, y, cellW, cellH, 6)
      ctx.fill()
      ctx.strokeStyle = EMPTY_SLOT_BORDER
      ctx.lineWidth = 1.5
      roundRectPath(ctx, x + 0.75, y + 0.75, cellW - 1.5, cellH - 1.5, 6)
      ctx.stroke()
      return
    }

    const card = cardsById.get(entry.cardId)
    const imageKey = resolvePrintingImage(card, entry.printingId)
    const image = cardImages.get(imageKey)
    ctx.save()
    roundRectPath(ctx, x, y, cellW, cellH, 6)
    ctx.clip()
    if (image) {
      ctx.drawImage(image, x, y, cellW, cellH)
    } else {
      ctx.fillStyle = SKY_LIGHT
      ctx.fillRect(x, y, cellW, cellH)
      ctx.fillStyle = TEXT_MAIN
      ctx.font = `700 13px "${SANS}"`
      ctx.textAlign = 'center'
      const label = card ? card.name : '不明なカード'
      wrapLines(ctx, label, cellW - 10, 4).forEach((line, i) => ctx.fillText(line, x + cellW / 2, y + cellH / 2 + i * 16))
      ctx.textAlign = 'left'
    }
    ctx.restore()
  })

  // 右: 詳細情報パネル
  const rightX = PAD + LEFT_COL_WIDTH + COLUMN_GAP
  let cursorY = gridY

  // Lv分布（縦棒）
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 18px "${SANS}"`
  ctx.fillText('Lv分布', rightX, cursorY)

  const levels = levelDistribution(deck.cards, cardsById)
  const maxLevelCount = Math.max(1, ...levels.map((l) => l.count))
  const levelBarW = (RIGHT_COL_WIDTH - 7 * 10) / 8
  const levelBarMaxH = 100
  const levelBarBaseY = cursorY + 24 + levelBarMaxH
  levels.forEach(({ level, count }, index) => {
    const barX = rightX + index * (levelBarW + 10)
    const barH = count === 0 ? 2 : (count / maxLevelCount) * levelBarMaxH
    ctx.fillStyle = SECONDARY
    ctx.fillRect(barX, levelBarBaseY - barH, levelBarW, barH)
    ctx.fillStyle = TEXT_MUTED
    ctx.font = `500 13px "${SANS}"`
    ctx.textAlign = 'center'
    ctx.fillText(`Lv${level}`, barX + levelBarW / 2, levelBarBaseY + 20)
    ctx.fillStyle = TEXT_MAIN
    ctx.font = `700 15px "${DISPLAY}"`
    ctx.fillText(String(count), barX + levelBarW / 2, levelBarBaseY + 40)
    ctx.textAlign = 'left'
  })

  cursorY += LEVEL_SECTION_HEIGHT + SECTION_GAP

  // 色別の枚数（横棒グラフ。トリガー色の強調は行わない）
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 18px "${SANS}"`
  ctx.fillText('色別の枚数', rightX, cursorY)

  const colors = colorDistribution(deck.cards, cardsById)
  const maxColorCount = Math.max(1, ...colors.map((c) => c.count))
  const colorRowH = (COLOR_SECTION_HEIGHT - 34) / colors.length
  const colorLabelW = 56
  const colorCountW = 48
  const colorBarMaxW = RIGHT_COL_WIDTH - colorLabelW - colorCountW - 16
  colors.forEach(({ color, count }, index) => {
    const rowY = cursorY + 34 + index * colorRowH
    const dotCy = rowY + colorRowH / 2 - 8

    ctx.beginPath()
    ctx.arc(rightX + 8, dotCy, 8, 0, Math.PI * 2)
    ctx.fillStyle = COLOR_HEX[color]
    ctx.fill()
    if (color === 'Y') {
      ctx.strokeStyle = '#c99a00'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.fillStyle = TEXT_MUTED
    ctx.font = `500 13px "${SANS}"`
    ctx.textAlign = 'left'
    ctx.fillText(COLOR_LABEL[color], rightX + 20, dotCy + 5)

    const barX = rightX + colorLabelW
    const barW = count === 0 ? 2 : (count / maxColorCount) * colorBarMaxW
    ctx.fillStyle = EMPTY_SLOT
    ctx.fillRect(barX, dotCy - 8, colorBarMaxW, 16)
    ctx.fillStyle = COLOR_HEX[color]
    ctx.fillRect(barX, dotCy - 8, barW, 16)

    ctx.fillStyle = TEXT_MAIN
    ctx.font = `700 14px "${DISPLAY}"`
    ctx.fillText(String(count), barX + colorBarMaxW + 10, dotCy + 5)
  })

  cursorY += COLOR_SECTION_HEIGHT + SECTION_GAP

  // デッキコード・書き出した日付
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 15px "${SANS}"`
  ctx.fillText('デッキコード', rightX, cursorY)
  const codeBoxW = RIGHT_COL_WIDTH
  ctx.fillStyle = '#f7fafd'
  roundRectPath(ctx, rightX, cursorY + 10, codeBoxW, 64, 6)
  ctx.fill()
  ctx.strokeStyle = BORDER
  roundRectPath(ctx, rightX + 0.5, cursorY + 10.5, codeBoxW - 1, 63, 6)
  ctx.stroke()
  ctx.fillStyle = TEXT_MAIN
  ctx.font = '13px monospace'
  const codeLines = wrapLines(ctx, deckCode, codeBoxW - 24, 3)
  codeLines.forEach((line, index) => ctx.fillText(line, rightX + 12, cursorY + 32 + index * 18))

  ctx.fillStyle = TEXT_MUTED
  ctx.font = `500 13px "${SANS}"`
  ctx.fillText(`書き出した日: ${formatDate(new Date())}`, rightX, cursorY + 100)

  cursorY += CODE_SECTION_HEIGHT + SECTION_GAP

  // QRコード
  if (qrImage) {
    ctx.drawImage(qrImage, rightX, cursorY, QR_SIZE, QR_SIZE)
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('画像の書き出しに失敗しました'))
    }, 'image/png')
  })
}

/** ファイル名に使えない文字を置き換える */
export function deckImageFileName(deckName: string): string {
  const safe = deckName.replace(/[\\/:*?"<>|]/g, '_').trim()
  return `${safe || 'デッキ'}.png`
}
