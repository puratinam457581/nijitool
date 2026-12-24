import { describe, expect, it } from 'vitest'
import { normalizeCard, parseNumberInput } from '../../tools/card-input/src/lib/normalizeCard'
import { validateCard, type ValidationContext } from '../../tools/card-input/src/lib/validateCard'
import { cardStatus, isCardEntered } from '../../tools/card-input/src/lib/cardStatus'
import type { Card } from '../../src/types/card'

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  return {
    id: overrides.id,
    name: 'テスト',
    nameKana: 'てすと',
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
    text: '',
    relatedLivers: [],
    products: ['T01'],
    printings: [{ printingId: `${overrides.id}-C`, rarity: 'C', image: `${overrides.id}-C` }],
    ...overrides,
  }
}

const context: ValidationContext = {
  knownLiverNames: new Set(['歌うたいのメロ']),
  knownTags: new Set(['ゲーマー']),
  knownBracketLabels: new Set(['登場時', '起動メイン', '常時', 'ブロッカー', 'カラーコール成功時', 'バトル勝利時', '1ターンに1回']),
}

describe('カラーカードの入力状態', () => {
  const card = makeCard({
    id: 'NJ-BP01-C01',
    type: 'color',
    name: '赤',
    nameKana: 'あか',
    classes: [],
    level: undefined,
    power: undefined,
    printings: [{ printingId: 'NJ-BP01-C01', image: 'NJ-BP01-C01', rarity: 'C★' }],
  })

  it('色とレアリティが入っていれば、Lv・パワーがなくても入力済み', () => {
    expect(cardStatus(card, undefined)).toBe('entered')
  })

  it('色、印刷情報、またはレアリティが欠けていれば未入力', () => {
    expect(isCardEntered({ ...card, colors: [] })).toBe(false)
    expect(isCardEntered({ ...card, printings: [] })).toBe(false)
    expect(isCardEntered({ ...card, printings: [{ ...card.printings[0], rarity: undefined }] })).toBe(false)
  })
})

describe('normalizeCard', () => {
  it('名前・読み仮名・タグなどの前後の空白を取り除く', () => {
    const card = makeCard({ id: 'A', name: '  メロ  ', nameKana: '  めろ  ', tags: [' ゲーマー ', ''] })
    const normalized = normalizeCard(card)
    expect(normalized.name).toBe('メロ')
    expect(normalized.nameKana).toBe('めろ')
    expect(normalized.tags).toEqual(['ゲーマー'])
  })

  it('全角英数字を半角にそろえる', () => {
    const card = makeCard({ id: 'A', name: 'ＳＲの歌姫' })
    expect(normalizeCard(card).name).toBe('SRの歌姫')
  })

  it('読み仮名の全角カタカナをひらがなにそろえる', () => {
    const card = makeCard({ id: 'A', nameKana: 'メロ' })
    expect(normalizeCard(card).nameKana).toBe('めろ')
  })

  it('印刷違いのレアリティも前後の空白を取り除く（未入力はそのまま）', () => {
    const card = makeCard({
      id: 'A',
      printings: [
        { printingId: 'A-C', rarity: ' C ', image: 'A-C' },
        { printingId: 'A-S2', image: 'A-S2' },
      ],
    })
    const normalized = normalizeCard(card)
    expect(normalized.printings[0].rarity).toBe('C')
    expect(normalized.printings[1].rarity).toBeUndefined()
  })
})

describe('parseNumberInput', () => {
  it('全角数字を半角の数値にする', () => {
    expect(parseNumberInput('７')).toBe(7)
  })

  it('数字以外は undefined', () => {
    expect(parseNumberInput('')).toBeUndefined()
    expect(parseNumberInput('abc')).toBeUndefined()
  })
})

describe('validateCard', () => {
  it('必須項目が埋まっていればエラーなし', () => {
    const card = makeCard({ id: 'A' })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
  })

  it('名前・読み仮名が空ならエラー', () => {
    const card = makeCard({ id: 'A', name: '', nameKana: '' })
    const result = validateCard(card, context)
    expect(result.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['name', 'nameKana']))
  })

  it('ライバーでLv・パワーが無ければエラー', () => {
    const card = makeCard({ id: 'A', level: undefined, power: undefined })
    const result = validateCard(card, context)
    expect(result.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['level', 'power']))
  })

  it('ライバーでも色が無い（無色）カードはエラーにならない', () => {
    const card = makeCard({ id: 'A', colors: [] })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
  })

  it('チャンネルは関わるライバーが空ならエラー', () => {
    const card = makeCard({ id: 'A', type: 'channel', level: undefined, power: undefined, colors: [], relatedLivers: [] })
    const result = validateCard(card, context)
    expect(result.errors.some((e) => e.field === 'relatedLivers')).toBe(true)
  })

  it('チャンネルは関わるライバーがあればエラーにならない', () => {
    const card = makeCard({
      id: 'A',
      type: 'channel',
      level: undefined,
      power: undefined,
      colors: [],
      relatedLivers: ['歌うたいのメロ'],
    })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
  })

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1])('Lvが %s ならエラー', (level) => {
    const card = makeCard({ id: 'A', level })
    const result = validateCard(card, context)
    expect(result.errors.some((e) => e.field === 'level')).toBe(true)
  })

  it('イベントはパワーが無くてもエラーにならない（Lvは必須）', () => {
    const card = makeCard({ id: 'A', type: 'event', level: 2, power: undefined, colors: [] })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
  })

  it('イベント・ステージでもLvが無ければエラー', () => {
    const event = makeCard({ id: 'A', type: 'event', level: undefined, power: undefined, colors: [] })
    const stage = makeCard({ id: 'A', type: 'stage', level: undefined, power: undefined, colors: [] })
    expect(validateCard(event, context).errors.some((e) => e.field === 'level')).toBe(true)
    expect(validateCard(stage, context).errors.some((e) => e.field === 'level')).toBe(true)
  })

  it('ライバーのLvに7の上限はない', () => {
    const card = makeCard({ id: 'A', level: 9 })
    expect(validateCard(card, context).errors).toEqual([])
  })

  it('カラーカードはLv・パワーが無くてもエラーにならない', () => {
    const card = makeCard({ id: 'A', type: 'color', classes: [], level: undefined, power: undefined, colors: ['R'] })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
  })

  it('レアリティ未入力は注意（保存できる）', () => {
    const card = makeCard({ id: 'A', printings: [{ printingId: 'A', image: 'A' }] })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
    expect(result.warnings.some((w) => w.field === 'printings')).toBe(true)
  })

  it('候補にないタグ・ライバー名は注意', () => {
    const card = makeCard({ id: 'A', tags: ['未知のタグ'], relatedLivers: ['未知のライバー'] })
    const result = validateCard(card, context)
    expect(result.warnings.map((w) => w.field)).toEqual(expect.arrayContaining(['tags', 'relatedLivers']))
  })

  it('限定が「同じ#」でタグが無ければ注意', () => {
    const card = makeCard({ id: 'A', tags: [], limited: { kind: 'selfTag', value: '' } })
    const result = validateCard(card, context)
    expect(result.warnings.some((w) => w.field === 'limited')).toBe(true)
  })

  it('限定が「同じ#」でもタグがあれば注意にならない', () => {
    const card = makeCard({ id: 'A', tags: ['ゲーマー'], limited: { kind: 'selfTag', value: '' } })
    const result = validateCard(card, context)
    expect(result.warnings.some((w) => w.field === 'limited')).toBe(false)
  })

  it('限定（名前）が候補にないと注意、候補にあればなし', () => {
    const ng = makeCard({ id: 'A', limited: { kind: 'name', value: '未知のライバー' } })
    expect(validateCard(ng, context).warnings.some((w) => w.field === 'limited')).toBe(true)

    const ok = makeCard({ id: 'A', limited: { kind: 'name', value: '歌うたいのメロ' } })
    expect(validateCard(ok, context).warnings.some((w) => w.field === 'limited')).toBe(false)
  })

  it('効果テキストの【】の閉じ忘れはエラー', () => {
    const card = makeCard({ id: 'A', text: '【登場時 カードを1枚引く。' })
    const result = validateCard(card, context)
    expect(result.errors.some((e) => e.field === 'text')).toBe(true)
  })

  it('決まった書き方の【】はエラーにも注意にもならない', () => {
    const card = makeCard({ id: 'A', text: '【起動メイン】カードを1枚引く。\n【1ターンに1回】' })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('テンプレートにない【】の書き方は注意', () => {
    const card = makeCard({ id: 'A', text: '【謎の効果】カードを1枚引く。' })
    const result = validateCard(card, context)
    expect(result.warnings.some((w) => w.message.includes('謎の効果'))).toBe(true)
  })

  it('トリガーの色指定はテンプレート判定の対象外（効果テキストの既存ルールどおり）', () => {
    const card = makeCard({ id: 'A', text: '【トリガー:R/B】このカードを手札に加える。' })
    const result = validateCard(card, context)
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
  })
})
