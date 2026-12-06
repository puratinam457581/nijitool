// デッキ画像（PNG）の書き出し（CONTENTS.md 7-1）。
// Canvasで直接描画し、どの端末で書き出しても同じ大きさ・10×5になるようにする（画面のレイアウトとは別物）。
// 他ツールの書き出し画像の配置は写さず、ここで独自に組んだ配置にする
import { COLOR_LABEL, TYPE_LABEL } from './cardLabels'
import { colorDistribution, levelDistribution, typeDistribution, unreachableTriggerColors } from './deckAnalysis'
import { sortDeckCardsByLevel, sortDeckCardsByType } from './deckSort'
import { getImageUrl } from './images'
import type { Card, Color } from '../types/card'
import type { Deck, DeckCardEntry } from '../types/deck'

export type DeckImageOrder = 'A' | 'B'

const CANVAS_WIDTH = 1440
const PAD = 48
const HEADER_HEIGHT = 200
const GRID_COLS = 10
const GRID_ROWS = 5
const GRID_GAP = 10
const CARD_RATIO = 63 / 88
/** チャンネルカードは実物が横長なので、縦横を入れ替えた比率で描く */
const CHANNEL_RATIO = 88 / 63
const ANALYSIS_HEIGHT = 240
const FOOTER_HEIGHT = 220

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
  order: DeckImageOrder,
  deckCode: string,
  qrDataUrl: string | null,
): Promise<Blob> {
  await document.fonts.ready

  const sortedCards = order === 'A' ? sortDeckCardsByType(deck.cards, cardsById) : sortDeckCardsByLevel(deck.cards, cardsById)
  const flat = flattenCards(sortedCards).slice(0, GRID_COLS * GRID_ROWS)
  const slots: (DeckCardEntry | null)[] = Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => flat[i] ?? null)

  const innerWidth = CANVAS_WIDTH - PAD * 2
  const cellW = (innerWidth - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS
  const cellH = cellW / CARD_RATIO
  const gridHeight = cellH * GRID_ROWS + GRID_GAP * (GRID_ROWS - 1)
  const canvasHeight = HEADER_HEIGHT + gridHeight + ANALYSIS_HEIGHT + FOOTER_HEIGHT + PAD * 2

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

  // ヘッダー帯
  ctx.fillStyle = PRIMARY
  ctx.fillRect(0, 0, CANVAS_WIDTH, HEADER_HEIGHT)

  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `800 40px "${SANS}"`
  const headerTextMaxWidth = CANVAS_WIDTH - PAD * 2 - 220
  const nameLines = wrapLines(ctx, deck.name || '名前未設定のデッキ', headerTextMaxWidth, 1)
  ctx.fillText(nameLines[0] ?? '', PAD, 70)

  if (deck.memo) {
    ctx.font = `500 20px "${SANS}"`
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    const memoLines = wrapLines(ctx, deck.memo, headerTextMaxWidth, 2)
    memoLines.forEach((line, index) => ctx.fillText(line, PAD, 106 + index * 28))
  }

  // チャンネル（ヘッダー右側）
  const channelImgW = 96
  const channelImgH = channelImgW / CHANNEL_RATIO
  const channelX = CANVAS_WIDTH - PAD - channelImgW - 180
  const channelY = (HEADER_HEIGHT - channelImgH) / 2
  if (channelImage) {
    ctx.save()
    roundRectPath(ctx, channelX, channelY, channelImgW, channelImgH, 8)
    ctx.clip()
    ctx.drawImage(channelImage, channelX, channelY, channelImgW, channelImgH)
    ctx.restore()
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    roundRectPath(ctx, channelX, channelY, channelImgW, channelImgH, 8)
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 24px "${SANS}"`
  const channelName = channel ? channel.name : 'チャンネル未選択'
  const channelNameLines = wrapLines(ctx, channelName, 160, 2)
  channelNameLines.forEach((line, index) =>
    ctx.fillText(line, channelX + channelImgW + 16, channelY + channelImgH / 2 - (channelNameLines.length - 1) * 14 + index * 28 + 8),
  )

  // 50枚のカード（10×5）
  const gridY = HEADER_HEIGHT + PAD
  slots.forEach((entry, index) => {
    const col = index % GRID_COLS
    const row = Math.floor(index / GRID_COLS)
    const x = PAD + col * (cellW + GRID_GAP)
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
      ctx.fillStyle = '#e8f3fd'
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

  // 分析（Lv分布・種類別・色別）
  const analysisY = gridY + gridHeight + 36
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 16px "${SANS}"`
  ctx.fillText('Lv分布', PAD, analysisY)

  const levels = levelDistribution(deck.cards, cardsById)
  const maxLevelCount = Math.max(1, ...levels.map((l) => l.count))
  const levelAreaWidth = 560
  const levelBarW = (levelAreaWidth - 7 * 10) / 8
  const levelBarMaxH = 90
  levels.forEach(({ level, count }, index) => {
    const barX = PAD + index * (levelBarW + 10)
    const barH = count === 0 ? 2 : (count / maxLevelCount) * levelBarMaxH
    ctx.fillStyle = SECONDARY
    ctx.fillRect(barX, analysisY + 20 + (levelBarMaxH - barH), levelBarW, barH)
    ctx.fillStyle = TEXT_MUTED
    ctx.font = `500 12px "${SANS}"`
    ctx.textAlign = 'center'
    ctx.fillText(`Lv${level}`, barX + levelBarW / 2, analysisY + 20 + levelBarMaxH + 18)
    ctx.fillStyle = TEXT_MAIN
    ctx.font = `700 14px "${DISPLAY}"`
    ctx.fillText(String(count), barX + levelBarW / 2, analysisY + 20 + levelBarMaxH + 36)
    ctx.textAlign = 'left'
  })

  // 種類別の枚数（Lv分布の下）
  const typeY = analysisY + 20 + levelBarMaxH + 56
  const types = typeDistribution(deck.cards, cardsById)
  ctx.font = `700 14px "${SANS}"`
  ctx.fillStyle = TEXT_MUTED
  let typeX = PAD
  for (const { type, count } of types) {
    ctx.fillStyle = TEXT_MUTED
    ctx.fillText(`${TYPE_LABEL[type]}`, typeX, typeY)
    ctx.fillStyle = TEXT_MAIN
    ctx.font = `700 16px "${DISPLAY}"`
    ctx.fillText(`${count}`, typeX, typeY + 24)
    ctx.font = `700 14px "${SANS}"`
    typeX += 130
  }

  // 色別の枚数（分析の右側）
  const colors = colorDistribution(deck.cards, cardsById)
  const warningColors = unreachableTriggerColors(channel, colors)
  const colorAreaX = PAD + levelAreaWidth + 48
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 16px "${SANS}"`
  ctx.fillText('色別の枚数（枠はチャンネルのトリガー色）', colorAreaX, analysisY)
  const colorGap = (CANVAS_WIDTH - PAD - colorAreaX) / colors.length
  colors.forEach(({ color, count }, index) => {
    const cx = colorAreaX + colorGap * index + colorGap / 2
    const cy = analysisY + 50
    const isTrigger = channel?.triggerColors.includes(color) ?? false
    if (isTrigger) {
      ctx.beginPath()
      ctx.arc(cx, cy, 20, 0, Math.PI * 2)
      ctx.strokeStyle = PRIMARY
      ctx.lineWidth = 3
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(cx, cy, 16, 0, Math.PI * 2)
    ctx.fillStyle = COLOR_HEX[color]
    ctx.fill()
    if (color === 'Y') {
      ctx.strokeStyle = '#c99a00'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.fillStyle = warningColors.includes(color) ? '#e0383e' : TEXT_MAIN
    ctx.font = `700 15px "${DISPLAY}"`
    ctx.textAlign = 'center'
    ctx.fillText(String(count), cx, cy + 42)
    ctx.font = `500 11px "${SANS}"`
    ctx.fillStyle = TEXT_MUTED
    ctx.fillText(COLOR_LABEL[color], cx, cy - 26)
    ctx.textAlign = 'left'
  })

  // フッター（デッキコード・QR・書き出した日付）
  const footerY = analysisY + ANALYSIS_HEIGHT - 30
  ctx.strokeStyle = BORDER
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, footerY)
  ctx.lineTo(CANVAS_WIDTH - PAD, footerY)
  ctx.stroke()

  const codeBoxY = footerY + 24
  const codeBoxW = CANVAS_WIDTH - PAD * 2 - 200
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 14px "${SANS}"`
  ctx.fillText('デッキコード', PAD, codeBoxY)
  ctx.fillStyle = '#f7fafd'
  roundRectPath(ctx, PAD, codeBoxY + 10, codeBoxW, 64, 6)
  ctx.fill()
  ctx.strokeStyle = BORDER
  roundRectPath(ctx, PAD + 0.5, codeBoxY + 10.5, codeBoxW - 1, 63, 6)
  ctx.stroke()
  ctx.fillStyle = TEXT_MAIN
  ctx.font = '13px monospace'
  const codeLines = wrapLines(ctx, deckCode, codeBoxW - 24, 3)
  codeLines.forEach((line, index) => ctx.fillText(line, PAD + 12, codeBoxY + 32 + index * 18))

  ctx.fillStyle = TEXT_MUTED
  ctx.font = `500 13px "${SANS}"`
  ctx.fillText(`書き出した日: ${formatDate(new Date())}`, PAD, codeBoxY + 100)

  if (qrImage) {
    const qrSize = 120
    const qrX = CANVAS_WIDTH - PAD - qrSize
    ctx.drawImage(qrImage, qrX, codeBoxY + 4, qrSize, qrSize)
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
