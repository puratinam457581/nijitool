import { describe, expect, it } from 'vitest'
import { colorCardName, colorCardNameKana, printingDisplayLabel } from '../../src/lib/cardLabels'

describe('colorCardName / colorCardNameKana', () => {
  it('色からカラーカードの名前・読み仮名を作る', () => {
    expect(colorCardName('R')).toBe('赤')
    expect(colorCardNameKana('R')).toBe('あか')
    expect(colorCardName('V')).toBe('紫')
    expect(colorCardNameKana('V')).toBe('むらさき')
  })
})

describe('printingDisplayLabel', () => {
  it('レアリティが決まっていれば、それを優先して出す', () => {
    expect(printingDisplayLabel({ printingId: 'A', rarity: 'SR', image: 'A', sequence: 2 })).toBe('SR')
  })

  it('レアリティが無く連番（カラーカード）なら「イラスト${連番}」を出す', () => {
    expect(printingDisplayLabel({ printingId: 'A', image: 'A', sequence: 1 })).toBe('イラスト1')
    expect(printingDisplayLabel({ printingId: 'A-2', image: 'A-2', sequence: 2 })).toBe('イラスト2')
  })

  it('レアリティも連番も無ければ、版の種類を出す', () => {
    expect(printingDisplayLabel({ printingId: 'A', image: 'A' })).toBe('通常')
    expect(printingDisplayLabel({ printingId: 'A-P', image: 'A-P', kind: 'parallel' })).toBe('パラレル')
  })
})
