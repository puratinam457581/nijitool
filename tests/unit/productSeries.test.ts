import { describe, expect, it } from 'vitest'
import { groupProductsBySeries } from '../../src/lib/productSeries'
import type { ProductMetaRow } from '../../src/lib/db'

function product(id: string): ProductMetaRow {
  return { id, name: id, releaseDate: '2026-12-26', cardsHash: '', imagesHash: '' }
}

describe('groupProductsBySeries', () => {
  it('商品番号の先頭アルファベットでシリーズごとにグループ分けする', () => {
    const groups = groupProductsBySeries([product('BP01'), product('SD01'), product('SD02')])
    expect(groups.map((g) => g.seriesKey)).toEqual(['BP', 'SD'])
  })

  it('シリーズの並びはアルファベット順', () => {
    const groups = groupProductsBySeries([product('SD01'), product('BP01')])
    expect(groups.map((g) => g.seriesKey)).toEqual(['BP', 'SD'])
  })

  it('シリーズ内は商品番号の新しい方（数字が大きい方）が先頭に来る', () => {
    const groups = groupProductsBySeries([product('SD01'), product('SD02'), product('SD03'), product('SD04')])
    expect(groups[0].products.map((p) => p.id)).toEqual(['SD04', 'SD03', 'SD02', 'SD01'])
  })

  it('知っているシリーズは日本語名、知らないシリーズは符号そのままを見出しにする', () => {
    const groups = groupProductsBySeries([product('BP01'), product('SD01'), product('EX01')])
    const labelByKey = new Map(groups.map((g) => [g.seriesKey, g.label]))
    expect(labelByKey.get('BP')).toBe('ブースターパック')
    expect(labelByKey.get('SD')).toBe('スターターデッキ')
    expect(labelByKey.get('EX')).toBe('EX')
  })

  it('新しい番号の商品（BP02）が増えると、既存の先頭（BP01）の左隣（配列の先頭）に来る', () => {
    const groups = groupProductsBySeries([product('BP01'), product('BP02')])
    expect(groups[0].products.map((p) => p.id)).toEqual(['BP02', 'BP01'])
  })
})
