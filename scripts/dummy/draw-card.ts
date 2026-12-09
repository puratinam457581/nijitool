// ダミーカード1枚分の仮画像を作る（CLAUDE.md 6-7: 63:88比率・クラス色の枠・名前・Lv・「DUMMY」の文字）。
// SVGを組み立ててから sharp で WebP に変換する（node-canvasのネイティブビルドを避けるため）。
import sharp from 'sharp'
import { cardAspectRatio } from '../../src/lib/cardLabels.ts'
import type { Card, CardClass, Color } from '../../src/types/card.ts'

const CLASS_COLOR: Record<CardClass, string> = {
  sol: '#E8457A',
  luna: '#2F6FDB',
  comet: '#13A79E',
  stella: '#F2B705',
}

/** src/theme.css の --color-nj-* と合わせた色。カラーカードの枠の色に使う */
const COLOR_HEX: Record<Color, string> = {
  R: '#e5333a',
  O: '#f08a24',
  Y: '#f5c518',
  G: '#1ea86b',
  B: '#1e88e5',
  I: '#2f3c9e',
  V: '#8e44ad',
}

const TYPE_LABEL: Record<Card['type'], string> = {
  liver: 'LIVER',
  event: 'EVENT',
  stage: 'STAGE',
  channel: 'CHANNEL',
  color: 'COLOR',
}

/** 名前を最大2行・指定文字数で折り返す（収まらなければ末尾を…にする） */
function wrapName(name: string, maxCharsPerLine: number): string[] {
  if (name.length <= maxCharsPerLine) return [name]
  const line1 = name.slice(0, maxCharsPerLine)
  let line2 = name.slice(maxCharsPerLine, maxCharsPerLine * 2)
  if (name.length > maxCharsPerLine * 2) {
    line2 = `${line2.slice(0, maxCharsPerLine - 1)}…`
  }
  return [line1, line2]
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function buildSvg(card: Card, rarity: string, width: number): string {
  // チャンネルカードは横長（88:63）、それ以外は縦長（63:88）。実物の縦横比に合わせないと
  // 画面側（object-cover）で大きく切り取られてガビガビに見えてしまう
  const [ratioW, ratioH] = cardAspectRatio(card.type).split('/').map(Number)
  const height = Math.round((width * ratioH) / ratioW)
  const classColor = card.classes[0] ? CLASS_COLOR[card.classes[0]] : COLOR_HEX[card.colors[0]]
  const borderWidth = Math.max(2, Math.round(width * 0.03))
  const radius = Math.round(width * 0.04)
  const maxCharsPerLine = width >= 400 ? 10 : 7
  const nameLines = wrapName(card.name, maxCharsPerLine)
  const nameFontSize = Math.round(width * (width >= 400 ? 0.075 : 0.085))
  const nameStartY = height * 0.58

  const levelBadge =
    card.level === undefined
      ? ''
      : `
    <path d="M0,0 L${width * 0.22},0 L${width * 0.22},${width * 0.16} L${width * 0.16},${width * 0.22} L0,${width * 0.22} Z"
          fill="#0B2B4C" />
    <text x="${width * 0.045}" y="${width * 0.145}" font-family="'Exo 2', sans-serif" font-weight="700"
          font-size="${width * 0.095}" fill="#FFFFFF" text-anchor="start">Lv${card.level}</text>`

  const nameText = nameLines
    .map(
      (line, i) =>
        `<text x="${width / 2}" y="${nameStartY + i * nameFontSize * 1.3}" font-family="'Noto Sans JP', sans-serif"
          font-weight="700" font-size="${nameFontSize}" fill="#0F2238" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join('\n')

  return `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="card-clip">
      <rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" />
    </clipPath>
  </defs>
  <g clip-path="url(#card-clip)">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#FFFFFF" />
    <rect x="0" y="0" width="${width}" height="${height * 0.32}" fill="${classColor}" />
    <text x="${width / 2}" y="${height * 0.12}" font-family="'Montserrat', sans-serif" font-weight="700"
          font-size="${width * 0.07}" letter-spacing="2" fill="#FFFFFF" text-anchor="middle">${TYPE_LABEL[card.type]}</text>
    ${nameText}
    <text x="${width / 2}" y="${height * 0.9}" font-family="'Exo 2', sans-serif" font-weight="700"
          font-size="${width * 0.06}" fill="#5E6E82" text-anchor="middle">${escapeXml(rarity)} / ${escapeXml(card.id)}</text>
    <text x="${width / 2}" y="${height / 2}" font-family="'Exo 2', sans-serif" font-weight="800" font-style="italic"
          font-size="${width * 0.22}" fill="#0B2B4C" fill-opacity="0.12" text-anchor="middle"
          transform="rotate(-18 ${width / 2} ${height / 2})">DUMMY</text>
    ${levelBadge}
    <rect x="${borderWidth / 2}" y="${borderWidth / 2}" width="${width - borderWidth}" height="${height - borderWidth}"
          rx="${radius}" ry="${radius}" fill="none" stroke="${classColor}" stroke-width="${borderWidth}" />
  </g>
</svg>`
}

/** 1つの印刷違いにつき、小(幅200px前後)・大(幅600px前後)のWebP画像を作る */
export async function drawPrinting(
  card: Card,
  rarity: string,
): Promise<{ small: Buffer; large: Buffer }> {
  const [small, large] = await Promise.all([
    sharp(Buffer.from(buildSvg(card, rarity, 200))).webp({ quality: 85 }).toBuffer(),
    sharp(Buffer.from(buildSvg(card, rarity, 600))).webp({ quality: 85 }).toBuffer(),
  ])
  return { small, large }
}
