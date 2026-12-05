import { describe, expect, it } from 'vitest'
import { decodeDeck, deckUrl, encodeDeck } from '../../src/lib/deckCode'
import type { DeckCardEntry } from '../../src/types/deck'

/** 形式1のテスト用コードを組み立てるための、UTF-8→base64url変換（deckCode.tsと同じ方式） */
function bytesToBase64UrlForTest(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

interface SimpleDeck {
  channelId: string | null
  cards: DeckCardEntry[]
  name: string
}

function makeDeck(overrides: Partial<SimpleDeck> = {}): SimpleDeck {
  return {
    channelId: 'NJ-DM01-001',
    cards: [
      { cardId: 'NJ-DM01-004', printingId: 'NJ-DM01-004', count: 4 },
      { cardId: 'NJ-DM01-010', printingId: 'NJ-DM01-010-S2', count: 2 },
    ],
    name: 'メインデッキ',
    ...overrides,
  }
}

describe('encodeDeck / decodeDeck', () => {
  it('チャンネル・並び順・番号・印刷違い・枚数・デッキ名がすべて元に戻る', () => {
    const deck = makeDeck()
    const decoded = decodeDeck(encodeDeck(deck))
    expect(decoded).toEqual({
      channelId: deck.channelId,
      cards: deck.cards,
      name: deck.name,
    })
  })

  it('空のデッキでも元に戻る', () => {
    const deck = makeDeck({ cards: [], name: '空デッキ' })
    const decoded = decodeDeck(encodeDeck(deck))
    expect(decoded).toEqual({ channelId: deck.channelId, cards: [], name: '空デッキ' })
  })

  it('チャンネルなしでも元に戻る', () => {
    const deck = makeDeck({ channelId: null })
    const decoded = decodeDeck(encodeDeck(deck))
    expect(decoded?.channelId).toBeNull()
  })

  it('50枚・51枚以上でも元に戻る', () => {
    const cards50: DeckCardEntry[] = [{ cardId: 'NJ-DM01-001', printingId: 'NJ-DM01-001', count: 50 }]
    const deck50 = makeDeck({ cards: cards50 })
    expect(decodeDeck(encodeDeck(deck50))?.cards).toEqual(cards50)

    const cards51: DeckCardEntry[] = [{ cardId: 'NJ-DM01-001', printingId: 'NJ-DM01-001', count: 51 }]
    const deck51 = makeDeck({ cards: cards51 })
    expect(decodeDeck(encodeDeck(deck51))?.cards).toEqual(cards51)
  })

  it('日本語・記号・絵文字を含むデッキ名が元に戻る', () => {
    const name = '炎の弾！デッキ🔥（仮）'
    const deck = makeDeck({ name })
    expect(decodeDeck(encodeDeck(deck))?.name).toBe(name)
  })

  it('31文字以上の名前は30文字で切れる', () => {
    const longName = 'あ'.repeat(35)
    const deck = makeDeck({ name: longName })
    expect(decodeDeck(encodeDeck(deck))?.name).toBe('あ'.repeat(30))
  })

  it('知らない形の番号を含むデッキも元に戻る', () => {
    const weird: DeckCardEntry = { cardId: 'XX-999', printingId: 'XX-999-SP', count: 1 }
    const deck = makeDeck({ channelId: 'WEIRD-CH', cards: [weird] })
    const decoded = decodeDeck(encodeDeck(deck))
    expect(decoded?.channelId).toBe('WEIRD-CH')
    expect(decoded?.cards).toEqual([weird])
  })

  it('通常版だけのデッキは、特別イラスト版を含むデッキより短くなる', () => {
    const normalDeck = makeDeck({
      cards: [{ cardId: 'NJ-DM01-010', printingId: 'NJ-DM01-010', count: 2 }],
    })
    const specialDeck = makeDeck({
      cards: [{ cardId: 'NJ-DM01-010', printingId: 'NJ-DM01-010-S2', count: 2 }],
    })
    expect(encodeDeck(normalDeck).length).toBeLessThan(encodeDeck(specialDeck).length)
  })

  it('50枚の典型的なデッキのコード長を記録する（目安60文字前後、超えても失敗にはしない）', () => {
    const cards: DeckCardEntry[] = Array.from({ length: 13 }, (_, i) => ({
      cardId: `NJ-DM01-${String(i + 1).padStart(3, '0')}`,
      printingId: `NJ-DM01-${String(i + 1).padStart(3, '0')}`,
      count: i === 12 ? 2 : 4,
    }))
    const deck = makeDeck({ cards })
    const code = encodeDeck(deck)
    expect(code.length).toBeGreaterThan(0)
    expect(code.length).toBeLessThan(250)
  })

  it('壊れたコード・空文字・知らない版番号は読み込めない', () => {
    expect(decodeDeck('')).toBeNull()
    expect(decodeDeck('めちゃくちゃな文字列')).toBeNull()
    expect(decodeDeck('9_xxx')).toBeNull()
    const deck = makeDeck()
    const brokenVersion = encodeDeck(deck).replace(/^2_/, '9_')
    expect(decodeDeck(brokenVersion)).toBeNull()
  })

  it('対応表（old→new）にある番号が新しい番号に読み替わる', () => {
    const deck = makeDeck({
      channelId: 'NJ-DM01-001',
      cards: [{ cardId: 'NJ-OLD-001', printingId: 'NJ-OLD-001', count: 4 }],
    })
    const decoded = decodeDeck(encodeDeck(deck), { 'NJ-OLD-001': 'NJ-NEW-001' })
    expect(decoded?.cards).toEqual([{ cardId: 'NJ-NEW-001', printingId: 'NJ-NEW-001', count: 4 }])
  })

  it('形式1（旧版）で作られたコードも読み込める（通常版は <カード番号>-N だった）', () => {
    // 1_KDM01-001_1_KDM01-004__4_<デッキ名>: 形式1は通常版の印刷違いを "<カード番号>-N" として復元する
    const name = bytesToBase64UrlForTest('旧デッキ')
    const v1Code = `1_KDM01-001_1_KDM01-004__4_${name}`
    const decoded = decodeDeck(v1Code)
    expect(decoded).toEqual({
      channelId: 'NJ-DM01-001',
      cards: [{ cardId: 'NJ-DM01-004', printingId: 'NJ-DM01-004-N', count: 4 }],
      name: '旧デッキ',
    })
  })

  it('コードにURLで使えない文字が入っていない', () => {
    const code = encodeDeck(makeDeck({ name: '記号！？＠' }))
    expect(code).toMatch(/^[A-Za-z0-9\-_]+$/)
  })
})

describe('deckUrl', () => {
  it('#deck= に続けてコードを入れる', () => {
    expect(deckUrl('abc123', 'https://example.com/nijitool/')).toBe('https://example.com/nijitool/#deck=abc123')
  })
})
