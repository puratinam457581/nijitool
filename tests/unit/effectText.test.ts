import { describe, expect, it } from 'vitest'
import { parseEffectText } from '../../src/lib/effectText'

describe('parseEffectText', () => {
  it('タイミングの【】を分解する', () => {
    const segments = parseEffectText('【登場時】自分の山札の上から1枚を見る。')
    expect(segments).toEqual([
      { kind: 'tag', category: 'timing', raw: '【登場時】', label: '登場時' },
      { kind: 'text', value: '自分の山札の上から1枚を見る。' },
    ])
  })

  it('トリガーの【】から色を取り出す', () => {
    const segments = parseEffectText('【トリガー:R/O/Y】このカードを手札に加える。')
    expect(segments[0]).toEqual({
      kind: 'tag',
      category: 'trigger',
      raw: '【トリガー:R/O/Y】',
      label: 'トリガー',
      colors: ['R', 'O', 'Y'],
    })
  })

  it('キーワード能力の【】を分解する', () => {
    const segments = parseEffectText('【ブロッカー】')
    expect(segments).toEqual([{ kind: 'tag', category: 'keyword', raw: '【ブロッカー】', label: 'ブロッカー' }])
  })

  it('条件・制限の【】を分解する', () => {
    const segments = parseEffectText('【限定】ソルクラスのデッキでのみ使用できる。')
    expect(segments[0]).toEqual({ kind: 'tag', category: 'condition', raw: '【限定】', label: '限定' })
  })

  it('一覧に未登録の【】は条件・制限と同じ分類になる', () => {
    const segments = parseEffectText('【特殊早出し】条件を満たせば先に出せる。')
    expect(segments[0]).toEqual({ kind: 'tag', category: 'condition', raw: '【特殊早出し】', label: '特殊早出し' })
  })

  it('複数行・複数タグをまとめて分解する', () => {
    const segments = parseEffectText('【登場時】カードを引く。\n【1ターンに1回】')
    expect(segments).toEqual([
      { kind: 'tag', category: 'timing', raw: '【登場時】', label: '登場時' },
      { kind: 'text', value: 'カードを引く。\n' },
      { kind: 'tag', category: 'condition', raw: '【1ターンに1回】', label: '1ターンに1回' },
    ])
  })

  it('【】を含まないテキストはそのまま1つのtextになる', () => {
    expect(parseEffectText('ただの文章。')).toEqual([{ kind: 'text', value: 'ただの文章。' }])
  })
})
