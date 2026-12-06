// 商品（弾）のカバー画像（仮）を作る。本物のパッケージ写真が無いうちの仮置き用（CLAUDE.md 6-8 に準じた扱い）。
// カード1枚分の仮画像（draw-card.ts）と同じ要領で、SVGを組み立ててから sharp で WebP に変換する。
// 本物の画像に差し替えるときは、private-data/products/<弾コード>/cover-small.webp・cover-large.webp を
// 本物のファイルで上書きして npm run encrypt するだけでよい（暗号化・配信の仕組みは画像データと共通のため）。
import sharp from 'sharp'

const PALETTE = ['#0B2B4C', '#1F6FEB', '#13A79E', '#E8457A', '#7C3FD6', '#F2B705']

function colorFor(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** 名前を指定文字数で最大3行に折り返す（収まらなければ末尾を…にする） */
function wrapName(name: string, maxCharsPerLine: number): string[] {
  const lines: string[] = []
  let rest = name
  while (rest.length > 0 && lines.length < 3) {
    if (lines.length === 2 && rest.length > maxCharsPerLine) {
      lines.push(`${rest.slice(0, maxCharsPerLine - 1)}…`)
      rest = ''
    } else {
      lines.push(rest.slice(0, maxCharsPerLine))
      rest = rest.slice(maxCharsPerLine)
    }
  }
  return lines
}

function buildSvg(productId: string, name: string, releaseDate: string, width: number): string {
  const height = Math.round((width * 2) / 3)
  const color = colorFor(productId)
  const maxCharsPerLine = width >= 400 ? 14 : 9
  const nameLines = wrapName(name, maxCharsPerLine)
  const nameFontSize = Math.round(width * (width >= 400 ? 0.062 : 0.07))
  const nameStartY = height * 0.46 - ((nameLines.length - 1) * nameFontSize * 1.3) / 2

  const nameText = nameLines
    .map(
      (line, i) =>
        `<text x="${width / 2}" y="${nameStartY + i * nameFontSize * 1.3}" font-family="'Noto Sans JP', sans-serif"
          font-weight="700" font-size="${nameFontSize}" fill="#FFFFFF" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join('\n')

  return `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="${width}" height="${height}" fill="${color}" />
  <text x="${width / 2}" y="${height / 2}" font-family="'Exo 2', sans-serif" font-weight="800" font-style="italic"
        font-size="${width * 0.2}" fill="#FFFFFF" fill-opacity="0.14" text-anchor="middle"
        transform="rotate(-18 ${width / 2} ${height / 2})">DUMMY</text>
  <text x="${width * 0.06}" y="${height * 0.18}" font-family="'Montserrat', sans-serif" font-weight="700"
        font-size="${width * 0.06}" letter-spacing="2" fill="#FFFFFF" fill-opacity="0.85" text-anchor="start">${escapeXml(productId)}</text>
  ${nameText}
  <text x="${width / 2}" y="${height * 0.9}" font-family="'Exo 2', sans-serif" font-weight="700"
        font-size="${width * 0.05}" fill="#FFFFFF" fill-opacity="0.8" text-anchor="middle">${escapeXml(releaseDate)} 発売予定</text>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2" />
</svg>`
}

/** 商品カバー画像1つ分、小(幅300px前後)・大(幅600px前後)のWebP画像を作る */
export async function drawProductCover(
  productId: string,
  name: string,
  releaseDate: string,
): Promise<{ small: Buffer; large: Buffer }> {
  const [small, large] = await Promise.all([
    sharp(Buffer.from(buildSvg(productId, name, releaseDate, 300))).webp({ quality: 85 }).toBuffer(),
    sharp(Buffer.from(buildSvg(productId, name, releaseDate, 600))).webp({ quality: 85 }).toBuffer(),
  ])
  return { small, large }
}
