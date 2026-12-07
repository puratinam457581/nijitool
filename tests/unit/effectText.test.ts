import { describe, expect, it } from 'vitest'
import { parseEffectText, splitHashtags, splitLiverNames } from '../../src/lib/effectText'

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

describe('splitHashtags', () => {
  const knownTags = new Set(['お嬢様', 'ふわふわ'])

  it('#タグ名を見つけて分解する（タグ名の直後から普通の文章に戻る）', () => {
    const segments = splitHashtags('その中から#お嬢様か#ふわふわを持つカード', knownTags)
    expect(segments).toEqual([
      { kind: 'text', value: 'その中から' },
      { kind: 'hashtag', tag: 'お嬢様' },
      { kind: 'text', value: 'か' },
      { kind: 'hashtag', tag: 'ふわふわ' },
      { kind: 'text', value: 'を持つカード' },
    ])
  })

  it('一致するタグ名が無い#はそのまま文章として扱う', () => {
    expect(splitHashtags('番号は#123です。', knownTags)).toEqual([{ kind: 'text', value: '番号は#123です。' }])
  })

  it('タグ名の一覧が空なら分解しない', () => {
    expect(splitHashtags('#お嬢様', new Set())).toEqual([{ kind: 'text', value: '#お嬢様' }])
  })

  it('#を含まないテキストはそのまま1つのtextになる', () => {
    expect(splitHashtags('ただの文章。', knownTags)).toEqual([{ kind: 'text', value: 'ただの文章。' }])
  })

  it('より長く一致するタグ名を優先する', () => {
    const tags = new Set(['お嬢様', 'お嬢様育ち'])
    expect(splitHashtags('#お嬢様育ちの子', tags)).toEqual([
      { kind: 'hashtag', tag: 'お嬢様育ち' },
      { kind: 'text', value: 'の子' },
    ])
  })
})

describe('splitLiverNames', () => {
  const knownLiverNames = new Set(['でびでび・でびる', '剣持刀也'])

  it('ライバー名を見つけて分解する（#のような目印が無くても良い）', () => {
    const segments = splitLiverNames('自分のヨコの「でびでび・でびる」のライバー1枚をログに置いてもよい。', knownLiverNames)
    expect(segments).toEqual([
      { kind: 'text', value: '自分のヨコの「' },
      { kind: 'liverName', name: 'でびでび・でびる' },
      { kind: 'text', value: '」のライバー1枚をログに置いてもよい。' },
    ])
  })

  it('一致するライバー名が無ければそのまま文章として扱う', () => {
    expect(splitLiverNames('山札の上から1枚を見る。', knownLiverNames)).toEqual([
      { kind: 'text', value: '山札の上から1枚を見る。' },
    ])
  })

  it('ライバー名の一覧が空なら分解しない', () => {
    expect(splitLiverNames('剣持刀也', new Set())).toEqual([{ kind: 'text', value: '剣持刀也' }])
  })

  it('より長く一致するライバー名を優先する', () => {
    const names = new Set(['社築', '社築くん'])
    expect(splitLiverNames('社築くんのファン', names)).toEqual([
      { kind: 'liverName', name: '社築くん' },
      { kind: 'text', value: 'のファン' },
    ])
  })
})
