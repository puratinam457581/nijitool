// デッキコードとQR（docs/仕様_デッキコード.md が正）。
// 形式2: "<版番号>_<チャンネル>_<組数>_[<カード番号>_<印刷違い>_<枚数>]×組数_<デッキ名(base64url)>" を '_' で区切って並べる。
// デッキ名はUTF-8をbase64urlにしたもので、最後に置くことで、名前の中に '_' が混ざっても壊れない。
// 形式1との違いは「印刷違い」フィールドの通常版の表し方だけ（印刷違いのIDの付番ルールを変えたため）。
// 形式1で作られた古いコードも読み込めるよう、decodeDeckは版番号で読み方を切り替える。
import type { DeckCardEntry } from '../types/deck'

const CURRENT_FORMAT_VERSION = '2'
const MAX_NAME_LENGTH = 30

export interface DecodedDeck {
  channelId: string | null
  cards: DeckCardEntry[]
  name: string
}

/** 古い番号→新しい番号の対応表 */
export type CardIdMap = Record<string, string>

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** カード番号を縮める。"NJ-"で始まる既知の形は接頭辞を省く。知らない形はそのまま入れる */
function compactCardId(id: string): string {
  if (id.startsWith('NJ-')) return `K${id.slice(3)}`
  return `U${id}`
}

function expandCardId(token: string): string {
  if (token.startsWith('K')) return `NJ-${token.slice(1)}`
  if (token.startsWith('U')) return token.slice(1)
  throw new Error('invalid card id token')
}

/** 印刷違いが「通常版」（カード番号そのまま、印なし）なら空文字にして省く（形式2） */
function compactPrintingSuffix(cardId: string, printingId: string): string {
  if (printingId === cardId) return ''
  const prefix = `${cardId}-`
  if (printingId.startsWith(prefix)) return printingId.slice(prefix.length)
  // 想定と違う形のときは、丸ごとそのまま入れる逃げ道（通常の記号は "-" で始まらない）
  return `-${printingId}`
}

function expandPrintingSuffix(cardId: string, token: string): string {
  if (token === '') return cardId
  if (token.startsWith('-')) return token.slice(1)
  return `${cardId}-${token}`
}

/** 形式1（旧版）の読み込み専用。当時は通常版を <カード番号>-N と表していた */
function expandPrintingSuffixV1(cardId: string, token: string): string {
  if (token === '') return `${cardId}-N`
  if (token.startsWith('-')) return token.slice(1)
  return `${cardId}-${token}`
}

interface Group {
  cardId: string
  printingId: string
  count: number
}

/** デッキの並び順のまま、同じカード・同じ印刷違いが続く部分を1組にまとめる */
function mergeConsecutive(entries: DeckCardEntry[]): Group[] {
  const groups: Group[] = []
  for (const entry of entries) {
    const last = groups[groups.length - 1]
    if (last && last.cardId === entry.cardId && last.printingId === entry.printingId) {
      last.count += entry.count
    } else {
      groups.push({ cardId: entry.cardId, printingId: entry.printingId, count: entry.count })
    }
  }
  return groups
}

export function encodeDeck(deck: { channelId: string | null; cards: DeckCardEntry[]; name: string }): string {
  const groups = mergeConsecutive(deck.cards)
  const fields: string[] = [
    CURRENT_FORMAT_VERSION,
    deck.channelId ? compactCardId(deck.channelId) : '',
    String(groups.length),
  ]

  for (const group of groups) {
    fields.push(compactCardId(group.cardId))
    fields.push(compactPrintingSuffix(group.cardId, group.printingId))
    fields.push(String(group.count))
  }

  const truncatedName = Array.from(deck.name).slice(0, MAX_NAME_LENGTH).join('')
  fields.push(bytesToBase64Url(new TextEncoder().encode(truncatedName)))

  return fields.join('_')
}

/** 読み込めないときは null */
export function decodeDeck(code: string, idMap: CardIdMap = {}): DecodedDeck | null {
  if (typeof code !== 'string' || code.length === 0) return null

  let rest = code
  function takeField(): string | null {
    const idx = rest.indexOf('_')
    if (idx === -1) return null
    const field = rest.slice(0, idx)
    rest = rest.slice(idx + 1)
    return field
  }

  const version = takeField()
  if (version !== '1' && version !== CURRENT_FORMAT_VERSION) return null
  const expandSuffix = version === '1' ? expandPrintingSuffixV1 : expandPrintingSuffix

  const channelField = takeField()
  const countField = takeField()
  if (channelField === null || countField === null || !/^\d+$/.test(countField)) return null
  const groupCount = Number(countField)

  const rawGroups: { id: string; suffix: string; count: string }[] = []
  for (let i = 0; i < groupCount; i++) {
    const id = takeField()
    const suffix = takeField()
    const count = takeField()
    if (id === null || suffix === null || count === null || !/^\d+$/.test(count)) return null
    rawGroups.push({ id, suffix, count })
  }

  try {
    const channelId =
      channelField === ''
        ? null
        : (() => {
            const raw = expandCardId(channelField)
            return idMap[raw] ?? raw
          })()

    const cards: DeckCardEntry[] = rawGroups.map((group) => {
      const originalCardId = expandCardId(group.id)
      const cardId = idMap[originalCardId] ?? originalCardId
      const printingId = expandSuffix(cardId, group.suffix)
      return { cardId, printingId, count: Number(group.count) }
    })

    const name = new TextDecoder().decode(base64UrlToBytes(rest))

    return { channelId, cards, name }
  } catch {
    return null
  }
}

/** QRコード・共有用のURL。baseUrlを省くとブラウザの今のURL（#より前）を使う */
export function deckUrl(code: string, baseUrl?: string): string {
  const base = baseUrl ?? (typeof window !== 'undefined' ? window.location.href.split('#')[0] : '')
  return `${base}#deck=${code}`
}
