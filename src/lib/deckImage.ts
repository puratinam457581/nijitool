// デッキ画像（PNG）の書き出し（CONTENTS.md 7-1）。
// Canvasで直接描画し、どの端末で書き出しても同じ大きさ・10×5になるようにする（画面のレイアウトとは別物）。
// 下に50枚のカード（10×5）を全幅で並べる。デッキコードは出さず、その場所にメモを出す。
// 並び順は、デッキ編成側の並べ替えボタンで確定済みのdeck.cardsの順番をそのまま使う（この画面側の並び順切替は廃止）
//
// 上段のレイアウト（2026-12-08、ユーザーの指示で見直し）: 左右2列。
// 左列＝デッキ名・メモ・チャンネルカード（大きめ）を縦に並べる（以前はデッキ名・メモの下が空白になっていたため、
// その空いたスペースにチャンネルカードを移した。チャンネルカードは独立した列ではなくなった）。
// 右列＝QRコード（右上）＋ライバー/イベント/ステージの枚数（同じ行、QRの左側に幅いっぱい）、
// その下にLv分布・色別の枚数の2種類のグラフを縦ではなく横に並べる（色別の枚数は数字表示ではなく、
// Lv分布と同じ縦棒グラフのスタイルのまま。2026-12-07の指示を継続）。
// 左右で高さが余った方は、上下に均等に余白を振り分けて中央寄せする（片側だけ余白が偏らないように）。
import { COLOR_LABEL, TYPE_LABEL } from './cardLabels'
import { colorDistribution, levelDistribution, typeDistribution } from './deckAnalysis'
import { getImageUrl } from './images'
import type { Card, Color } from '../types/card'
import type { Deck, DeckCardEntry } from '../types/deck'

const CANVAS_WIDTH = 1840
const PAD = 48
const GRID_COLS = 10
const GRID_ROWS = 5
const GRID_GAP = 10
const CARD_RATIO = 63 / 88
/** チャンネルカードは実物が横長なので、縦横を入れ替えた比率で描く */
const CHANNEL_RATIO = 88 / 63
const BOTTOM_PAD = 48

// 上段（左列＝デッキ名・メモ・チャンネル／右列＝QR＋種類別の枚数／Lv分布・色別の枚数を横並び）
const BLOCK_GAP = 36
const LEFT_COL_W = 560
const RIGHT_COL_W = CANVAS_WIDTH - PAD * 2 - BLOCK_GAP - LEFT_COL_W
/** チャンネルカードの幅（左列の中で中央寄せ）。参考ツールの共有画像を実測した比率に近い大きさ */
const CHANNEL_IMG_W = 440
const QR_SIZE = 110

// 右列・1行目（QR＋種類別の枚数）
const QR_LABEL_GAP = 8
const QR_CONTENT_H = QR_SIZE + QR_LABEL_GAP + 14
const TYPE_BOX_H = 70
const TYPE_ROW_GAP = 20
const TYPE_ROW_H = Math.max(QR_CONTENT_H, TYPE_BOX_H)

// 右列・2行目（Lv分布・色別の枚数を横に並べる。同じ縦棒グラフのスタイル）
const CHART_GAP = 28
const CHART_W = (RIGHT_COL_W - CHART_GAP) / 2
const CHART_SECTION_H = 190

const SECTION_GAP = 24
const RIGHT_COL_H = TYPE_ROW_H + SECTION_GAP + CHART_SECTION_H

const HEADER_TO_GRID_GAP = 40

const COLOR_HEX: Record<Color, string> = {
  R: '#e5333a',
  O: '#f08a24',
  Y: '#f5c518',
  G: '#1ea86b',
  B: '#1e88e5',
  I: '#2f3c9e',
  V: '#8e44ad',
}

const TEXT_MAIN = '#0f2238'
const TEXT_MUTED = '#5e6e82'
const SECONDARY = '#1e88e5'
const BORDER = '#d5e1ee'
const BOX_FILL = '#f7fafd'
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

interface BarItem {
  label: string
  count: number
  color: string
  /** 白背景で見づらい色（黄）だけ、棒に枠を付ける */
  outline?: boolean
}

/** Lv分布・色別の枚数で共通の縦棒グラフ（タイトル→棒→ラベル→枚数の順） */
function drawBarChart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  title: string,
  bars: BarItem[],
) {
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 18px "${SANS}"`
  ctx.textAlign = 'left'
  ctx.fillText(title, x, y + 18)

  const maxCount = Math.max(1, ...bars.map((b) => b.count))
  const gap = 12
  const barW = (width - gap * (bars.length - 1)) / bars.length
  const barMaxH = 100
  const baseY = y + 40 + barMaxH

  bars.forEach((bar, index) => {
    const barX = x + index * (barW + gap)
    const barH = bar.count === 0 ? 2 : (bar.count / maxCount) * barMaxH
    ctx.fillStyle = bar.color
    ctx.fillRect(barX, baseY - barH, barW, barH)
    if (bar.outline) {
      ctx.strokeStyle = '#c99a00'
      ctx.lineWidth = 1
      ctx.strokeRect(barX + 0.5, baseY - barH + 0.5, barW - 1, Math.max(1, barH - 1))
    }
    ctx.textAlign = 'center'
    ctx.fillStyle = TEXT_MUTED
    ctx.font = `500 13px "${SANS}"`
    ctx.fillText(bar.label, barX + barW / 2, baseY + 20)
    ctx.fillStyle = TEXT_MAIN
    ctx.font = `700 15px "${DISPLAY}"`
    ctx.fillText(String(bar.count), barX + barW / 2, baseY + 40)
    ctx.textAlign = 'left'
  })
}

/**
 * デッキ画像（PNG）を描いて返す。50枚ちょうどで描画し、無ければ空き枠、
 * 50枚を超える分（ルール違反で組みかけのとき）は並び順の先頭50枚だけを描く
 */
export async function renderDeckImage(
  deck: Deck,
  channel: Card | null,
  cardsById: Map<string, Card>,
  qrDataUrl: string | null,
): Promise<Blob> {
  await document.fonts.ready

  const flat = flattenCards(deck.cards).slice(0, GRID_COLS * GRID_ROWS)
  const slots: (DeckCardEntry | null)[] = Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => flat[i] ?? null)

  const cellW = (CANVAS_WIDTH - PAD * 2 - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS
  const cellH = cellW / CARD_RATIO
  const gridHeight = cellH * GRID_ROWS + GRID_GAP * (GRID_ROWS - 1)

  const row1Y = PAD

  const [cardImages, channelImage, qrImage] = await Promise.all([
    loadCardImages(slots, cardsById),
    // チャンネルは500px幅と大きく表示するため、グリッド用の「小」ではなく「大（600px前後）」を使う（2026-12-07）
    channel
      ? getImageUrl(
          (channel.printings.find((p) => p.printingId === deck.channelPrintingId) ?? channel.printings[0]).image,
          'large',
        ).then((url) => (url ? loadImage(url) : null))
      : Promise.resolve(null),
    qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
  ])

  // 本番のcanvasを作る前に、デッキ名・メモ・チャンネル名の折り返し行数を測っておく（左列の高さがこれで決まるため）
  const measureCanvas = document.createElement('canvas')
  const measureCtx = measureCanvas.getContext('2d')
  if (!measureCtx) throw new Error('canvasの描画に対応していません')

  measureCtx.font = `800 34px "${SANS}"`
  const nameLines = wrapLines(measureCtx, deck.name || '名前未設定のデッキ', LEFT_COL_W, 1)

  let memoLines: string[] = []
  if (deck.memo) {
    measureCtx.font = `500 15px "${SANS}"`
    memoLines = wrapLines(measureCtx, deck.memo, LEFT_COL_W, 2)
  }

  measureCtx.font = `700 24px "${SANS}"`
  const channelName = channel ? channel.name : 'チャンネル未選択'
  const channelNameLines = wrapLines(measureCtx, channelName, LEFT_COL_W - 12, 2)

  // 左列（デッキ名・メモ・チャンネル）の高さ。ベースライン基準の積み上げ（詳しくは各fillTextの箇所を参照）
  const nameMemoBottom = deck.memo ? 105 + memoLines.length * 20 : 68
  const GAP_BEFORE_CHANNEL = 28
  const channelImgH = CHANNEL_IMG_W / CHANNEL_RATIO
  const channelTopY = nameMemoBottom + GAP_BEFORE_CHANNEL
  const channelNameBottom = channelTopY + channelImgH + 34 + (channelNameLines.length - 1) * 28 + 8
  const GAP_BEFORE_DATE = 20
  const dateBaselineY = channelNameBottom + GAP_BEFORE_DATE
  const leftContentH = dateBaselineY + 4

  const headerHeight = Math.max(leftContentH, RIGHT_COL_H)
  const leftTop = row1Y + (headerHeight - leftContentH) / 2
  const rightTop = row1Y + (headerHeight - RIGHT_COL_H) / 2

  const gridY = row1Y + headerHeight + HEADER_TO_GRID_GAP
  const canvasHeight = gridY + gridHeight + BOTTOM_PAD

  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = canvasHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvasの描画に対応していません')

  // 背景
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvasHeight)
  ctx.textBaseline = 'alphabetic'

  const nameX = PAD
  const rightColX = nameX + LEFT_COL_W + BLOCK_GAP

  // 左列 ブロック1: デッキ名・メモ（デッキコードの代わりにメモを出す）
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `700 14px "${SANS}"`
  ctx.fillText('デッキ名', nameX, leftTop + 14)

  ctx.fillStyle = TEXT_MAIN
  ctx.font = `800 34px "${SANS}"`
  ctx.fillText(nameLines[0] ?? '', nameX, leftTop + 58)

  if (deck.memo) {
    ctx.fillStyle = TEXT_MUTED
    ctx.font = `700 13px "${SANS}"`
    ctx.fillText('メモ', nameX, leftTop + 84)

    ctx.fillStyle = TEXT_MAIN
    ctx.font = `500 15px "${SANS}"`
    memoLines.forEach((line, index) => ctx.fillText(line, nameX, leftTop + 105 + index * 20))
  }

  // 左列 ブロック2: チャンネルカード（名前・メモの下の空いたスペースに大きめに表示。2026-12-08）
  const channelImgX = nameX + (LEFT_COL_W - CHANNEL_IMG_W) / 2
  const channelY = leftTop + channelTopY
  if (channelImage) {
    ctx.save()
    roundRectPath(ctx, channelImgX, channelY, CHANNEL_IMG_W, channelImgH, 12)
    ctx.clip()
    ctx.drawImage(channelImage, channelImgX, channelY, CHANNEL_IMG_W, channelImgH)
    ctx.restore()
  } else {
    ctx.fillStyle = SKY_LIGHT
    roundRectPath(ctx, channelImgX, channelY, CHANNEL_IMG_W, channelImgH, 12)
    ctx.fill()
  }
  ctx.fillStyle = TEXT_MAIN
  ctx.font = `700 24px "${SANS}"`
  ctx.textAlign = 'center'
  channelNameLines.forEach((line, index) =>
    ctx.fillText(line, nameX + LEFT_COL_W / 2, channelY + channelImgH + 34 + index * 28),
  )
  ctx.textAlign = 'left'

  // 左列 ブロック3: 書き出した日
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `500 13px "${SANS}"`
  ctx.fillText(`書き出した日: ${formatDate(new Date())}`, nameX, leftTop + dateBaselineY)

  // 右列・1行目: 種類別の枚数（ライバー/イベント/ステージ）とQRコード（右端、2026-12-08）
  const qrX = rightColX + RIGHT_COL_W - QR_SIZE
  const qrY = rightTop + (TYPE_ROW_H - QR_CONTENT_H) / 2
  if (qrImage) {
    ctx.drawImage(qrImage, qrX, qrY, QR_SIZE, QR_SIZE)
  } else {
    ctx.fillStyle = EMPTY_SLOT
    roundRectPath(ctx, qrX, qrY, QR_SIZE, QR_SIZE, 8)
    ctx.fill()
  }
  ctx.fillStyle = TEXT_MUTED
  ctx.font = `500 11px "${SANS}"`
  ctx.textAlign = 'center'
  ctx.fillText('スキャンして開く', qrX + QR_SIZE / 2, qrY + QR_SIZE + QR_LABEL_GAP + 11)
  ctx.textAlign = 'left'

  const typeAreaW = RIGHT_COL_W - QR_SIZE - TYPE_ROW_GAP
  const typeY = rightTop + (TYPE_ROW_H - TYPE_BOX_H) / 2
  const types = typeDistribution(deck.cards, cardsById)
  const typeBoxGap = 16
  const typeBoxW = (typeAreaW - typeBoxGap * (types.length - 1)) / types.length
  types.forEach(({ type, count }, index) => {
    const boxX = rightColX + index * (typeBoxW + typeBoxGap)
    ctx.fillStyle = BOX_FILL
    roundRectPath(ctx, boxX, typeY, typeBoxW, TYPE_BOX_H, 8)
    ctx.fill()
    ctx.strokeStyle = BORDER
    roundRectPath(ctx, boxX + 0.5, typeY + 0.5, typeBoxW - 1, TYPE_BOX_H - 1, 8)
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.fillStyle = TEXT_MUTED
    ctx.font = `700 14px "${SANS}"`
    ctx.fillText(TYPE_LABEL[type], boxX + typeBoxW / 2, typeY + 26)
    ctx.fillStyle = TEXT_MAIN
    ctx.font = `700 15px "${DISPLAY}"`
    ctx.fillText(`${count}枚`, boxX + typeBoxW / 2, typeY + 54)
    ctx.textAlign = 'left'
  })

  // 右列・2行目: Lv分布・色別の枚数を横に並べる（縦ではなく。2026-12-08、同じ縦棒グラフのスタイルは維持）
  const chartY = rightTop + TYPE_ROW_H + SECTION_GAP
  const levels = levelDistribution(deck.cards, cardsById)
  drawBarChart(
    ctx,
    rightColX,
    chartY,
    CHART_W,
    'Lv分布',
    levels.map(({ level, count }) => ({ label: `Lv${level}`, count, color: SECONDARY })),
  )

  const colors = colorDistribution(deck.cards, cardsById)
  drawBarChart(
    ctx,
    rightColX + CHART_W + CHART_GAP,
    chartY,
    CHART_W,
    '色別の枚数',
    colors.map(({ color, count }) => ({
      label: COLOR_LABEL[color],
      count,
      color: COLOR_HEX[color],
      outline: color === 'Y',
    })),
  )

  // 下段: 50枚のカード（10×5、全幅）
  const gridX = PAD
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
