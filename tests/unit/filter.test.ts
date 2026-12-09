import { describe, expect, it } from 'vitest'
import {
  countActiveConditions,
  DEFAULT_FILTER_STATE,
  filterCards,
  keywordOptions,
  matchesFilter,
  productOptions,
  tagOptions,
  type FilterState,
} from '../../src/lib/filter'
import type { ProductMetaRow } from '../../src/lib/db'
import type { Card } from '../../src/types/card'

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  const id = overrides.id
  return {
    id,
    name: 'カード',
    nameKana: 'かーど',
    type: 'liver',
    classes: ['sol'],
    level: 3,
    power: 5000,
    colors: ['R'],
    triggerColors: [],
    tags: [],
    limited: null,
    irisOne: false,
    keywords: [],
    text: '',
    relatedLivers: [],
    products: ['T01'],
    printings: [{ printingId: `${id}-C`, rarity: 'C', image: `${id}-C` }],
    ...overrides,
  }
}

const noOwned = new Map<string, number>()

describe('matchesFilter', () => {
  it('条件なしは常に一致する', () => {
    expect(matchesFilter(makeCard({ id: 'A' }), DEFAULT_FILTER_STATE, noOwned)).toBe(true)
  })

  it('種類で絞る', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, types: ['event'] }
    expect(matchesFilter(makeCard({ id: 'A', type: 'liver' }), filter, noOwned)).toBe(false)
    expect(matchesFilter(makeCard({ id: 'A', type: 'event' }), filter, noOwned)).toBe(true)
  })

  it('色「いずれかを含む」', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, colors: ['R', 'G'], colorMode: 'any' }
    expect(matchesFilter(makeCard({ id: 'A', colors: ['R'] }), filter, noOwned)).toBe(true)
    expect(matchesFilter(makeCard({ id: 'A', colors: ['B'] }), filter, noOwned)).toBe(false)
  })

  it('色「すべて含む」', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, colors: ['R', 'G'], colorMode: 'all' }
    expect(matchesFilter(makeCard({ id: 'A', colors: ['R', 'G', 'B'] }), filter, noOwned)).toBe(true)
    expect(matchesFilter(makeCard({ id: 'A', colors: ['R'] }), filter, noOwned)).toBe(false)
  })

  it('Lvの範囲で絞る', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, levelMin: 3, levelMax: 5 }
    expect(matchesFilter(makeCard({ id: 'A', level: 4 }), filter, noOwned)).toBe(true)
    expect(matchesFilter(makeCard({ id: 'A', level: 2 }), filter, noOwned)).toBe(false)
  })

  it('Lvが無いカードはLv絞り込みで除外される', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, levelMin: 0 }
    expect(matchesFilter(makeCard({ id: 'A', level: undefined, type: 'event', power: undefined }), filter, noOwned)).toBe(
      false,
    )
  })

  it('限定の絞り込み', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, limited: 'yes' }
    expect(matchesFilter(makeCard({ id: 'A', limited: { kind: 'tag', value: 'テスト' } }), filter, noOwned)).toBe(true)
    expect(matchesFilter(makeCard({ id: 'A', limited: null }), filter, noOwned)).toBe(false)
  })

  it('所持状況「持っている」', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, ownedStatus: 'owned' }
    const owned = new Map([['A-C', 1]])
    expect(matchesFilter(makeCard({ id: 'A' }), filter, owned)).toBe(true)
    expect(matchesFilter(makeCard({ id: 'B' }), filter, owned)).toBe(false)
  })

  it('所持状況「4枚未満」', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, ownedStatus: 'lessThanFour' }
    const owned = new Map([
      ['A-C', 4],
      ['B-C', 3],
    ])
    expect(matchesFilter(makeCard({ id: 'A' }), filter, owned)).toBe(false)
    expect(matchesFilter(makeCard({ id: 'B' }), filter, owned)).toBe(true)
  })

  it('レアリティで絞る（レアリティ未定の印刷違いはどのレアリティにも一致しない）', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, rarities: ['SR'] }
    expect(
      matchesFilter(makeCard({ id: 'A', printings: [{ printingId: 'A-SR', rarity: 'SR', image: 'A-SR' }] }), filter, noOwned),
    ).toBe(true)
    expect(
      matchesFilter(makeCard({ id: 'B', printings: [{ printingId: 'B', image: 'B' }] }), filter, noOwned),
    ).toBe(false)
  })

  it('タグで絞る', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, tags: ['ゲーマー'] }
    expect(matchesFilter(makeCard({ id: 'A', tags: ['ゲーマー'] }), filter, noOwned)).toBe(true)
    expect(matchesFilter(makeCard({ id: 'A', tags: ['歌'] }), filter, noOwned)).toBe(false)
  })

  it('クラスで絞る：2クラスを持つチャンネルは、どちらのクラスで絞ってもひっかかる', () => {
    const multiChannel = makeCard({ id: 'CH', type: 'channel', classes: ['luna', 'comet'] })
    expect(matchesFilter(multiChannel, { ...DEFAULT_FILTER_STATE, classes: ['luna'] }, noOwned)).toBe(true)
    expect(matchesFilter(multiChannel, { ...DEFAULT_FILTER_STATE, classes: ['comet'] }, noOwned)).toBe(true)
    expect(matchesFilter(multiChannel, { ...DEFAULT_FILTER_STATE, classes: ['sol'] }, noOwned)).toBe(false)
  })
})

describe('filterCards', () => {
  it('複数条件はすべて満たすカードだけ残す', () => {
    const cards = [
      makeCard({ id: 'A', type: 'liver', classes: ['sol'] }),
      makeCard({ id: 'B', type: 'liver', classes: ['luna'] }),
      makeCard({ id: 'C', type: 'event', classes: ['sol'] }),
    ]
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, types: ['liver'], classes: ['sol'] }
    expect(filterCards(cards, filter, noOwned).map((c) => c.id)).toEqual(['A'])
  })
})

describe('countActiveConditions', () => {
  it('既定値は0', () => {
    expect(countActiveConditions(DEFAULT_FILTER_STATE)).toBe(0)
  })

  it('設定した条件の数を数える', () => {
    const filter: FilterState = { ...DEFAULT_FILTER_STATE, types: ['liver'], limited: 'yes', tags: ['a'] }
    expect(countActiveConditions(filter)).toBe(3)
  })
})

describe('tagOptions', () => {
  it('タグごとの枚数を数え、ABC順・あいうえお順で並べる', () => {
    const cards = [
      makeCard({ id: 'A', tags: ['ゲーマー'] }),
      makeCard({ id: 'B', tags: ['ゲーマー', 'いつメン'] }),
      makeCard({ id: 'C', tags: ['Brown'] }),
    ]
    expect(tagOptions(cards)).toEqual([
      { value: 'Brown', label: '#Brown', count: 1 },
      { value: 'いつメン', label: '#いつメン', count: 1 },
      { value: 'ゲーマー', label: '#ゲーマー', count: 2 },
    ])
  })
})

describe('keywordOptions', () => {
  it('キーワード能力ごとの枚数を数える', () => {
    const cards = [
      makeCard({ id: 'A', keywords: ['ブロッカー'] }),
      makeCard({ id: 'B', keywords: ['ブロッカー'] }),
    ]
    expect(keywordOptions(cards)).toEqual([{ value: 'ブロッカー', label: 'ブロッカー', count: 2 }])
  })
})

describe('productOptions', () => {
  it('商品ごとの枚数を数え、商品名が無ければ商品コードをそのまま出す', () => {
    const cards = [
      makeCard({ id: 'A', products: ['BP01'] }),
      makeCard({ id: 'B', products: ['BP01', 'SD01'] }),
    ]
    const productNameById = new Map<string, ProductMetaRow>([
      ['BP01', { id: 'BP01', name: 'ブースターパック 虹の幕開け', releaseDate: '', cardsHash: '', imagesHash: '' }],
    ])
    expect(productOptions(cards, productNameById)).toEqual([
      { value: 'SD01', label: 'SD01', count: 1 },
      { value: 'BP01', label: 'ブースターパック 虹の幕開け', count: 2 },
    ])
  })
})
