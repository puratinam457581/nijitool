import { describe, expect, it } from 'vitest'
import { matchesKeyword, normalizeForSearch, searchCards } from '../../src/lib/search'
import type { Card } from '../../src/types/card'

function makeCard(overrides: Partial<Card>): Card {
  return {
    id: 'NJ-T01-001',
    name: 'テストカード',
    nameKana: 'てすとかーど',
    type: 'liver',
    classes: ['sol'],
    level: 1,
    power: 1000,
    colors: ['R'],
    triggerColors: [],
    tags: [],
    limited: null,
    irisOne: false,
    keywords: [],
    text: '【登場時】何も起きない。',
    relatedLivers: [],
    products: ['T01'],
    printings: [{ printingId: 'NJ-T01-001-N', rarity: 'C', image: 'NJ-T01-001-N' }],
    ...overrides,
  }
}

describe('normalizeForSearch', () => {
  it('カタカナをひらがなに変換する', () => {
    expect(normalizeForSearch('テスト')).toBe('てすと')
  })

  it('英字を小文字化する', () => {
    expect(normalizeForSearch('Fire')).toBe('fire')
  })
})

describe('matchesKeyword', () => {
  it('カタカナのキーワードでひらがなの読みに一致する', () => {
    const card = makeCard({ name: '若葉の守人', nameKana: 'わかばのもりびと' })
    expect(matchesKeyword(card, 'モリビト')).toBe(true)
  })

  it('ひらがなのキーワードでカタカナの名前に一致する', () => {
    const card = makeCard({ name: 'フレイムドラゴン', nameKana: 'ふれいむどらごん' })
    expect(matchesKeyword(card, 'どらごん')).toBe(true)
  })

  it('効果テキストの部分一致でも見つかる', () => {
    const card = makeCard({ text: '【トリガー:R】このカードを場に出す。' })
    expect(matchesKeyword(card, 'トリガー')).toBe(true)
  })

  it('タグの部分一致でも見つかる', () => {
    const card = makeCard({ tags: ['ゲーマー'] })
    expect(matchesKeyword(card, 'ゲーマー')).toBe(true)
  })

  it('一致しないキーワードはfalse', () => {
    const card = makeCard({})
    expect(matchesKeyword(card, '存在しない文字列')).toBe(false)
  })

  it('空のキーワードは常にtrue', () => {
    const card = makeCard({})
    expect(matchesKeyword(card, '   ')).toBe(true)
  })
})

describe('searchCards', () => {
  it('キーワードに一致するカードだけを返す', () => {
    const cards = [
      makeCard({ id: 'NJ-T01-001', name: 'りんご' }),
      makeCard({ id: 'NJ-T01-002', name: 'みかん' }),
    ]
    expect(searchCards(cards, 'りんご').map((c) => c.id)).toEqual(['NJ-T01-001'])
  })

  it('空のキーワードは全件返す', () => {
    const cards = [makeCard({ id: 'NJ-T01-001' }), makeCard({ id: 'NJ-T01-002' })]
    expect(searchCards(cards, '')).toHaveLength(2)
  })
})
