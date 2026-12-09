import { describe, expect, it } from 'vitest'
import { canAddCard, checkDeck, isCandidate } from '../../src/lib/ruleCheck'
import type { Card } from '../../src/types/card'
import type { Deck, DeckCardEntry } from '../../src/types/deck'

function makeCard(overrides: Partial<Card> & { id: string }): Card {
  const id = overrides.id
  return {
    id,
    name: `カード${id}`,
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

function makeDeck(overrides: Partial<Deck> & { id: string }): Deck {
  return {
    id: overrides.id,
    name: 'デッキ',
    memo: '',
    channelId: null,
    cards: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function entry(cardId: string, count: number, printingId?: string): DeckCardEntry {
  return { cardId, printingId: printingId ?? `${cardId}-C`, count }
}

const channel = makeCard({ id: 'CH-SOL', type: 'channel', classes: ['sol'], relatedLivers: ['LIVER-NAME'], tags: ['ゲーマー'] })
const otherChannel = makeCard({ id: 'CH-LUNA', type: 'channel', classes: ['luna'] })

function fillerEntries(count: number, startAt = 1): DeckCardEntry[] {
  const entries: DeckCardEntry[] = []
  for (let i = 0; i < count; i++) {
    const id = `FILL-${startAt + i}`
    entries.push(entry(id, 1))
  }
  return entries
}

describe('checkDeck', () => {
  it('ちょうど50枚・違反なしは空の配列', () => {
    const cards = [channel, ...Array.from({ length: 50 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deck = makeDeck({ id: 'D', channelId: channel.id, cards: fillerEntries(50) })
    expect(checkDeck(deck, cards)).toEqual([])
  })

  it('49枚はCOUNT_SHORT、51枚はCOUNT_OVER', () => {
    const cards = [channel, ...Array.from({ length: 51 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const short = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: fillerEntries(49) }), cards)
    expect(short).toContainEqual({ code: 'COUNT_SHORT', message: 'あと1枚足りません', cardIds: [] })

    const over = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: fillerEntries(51) }), cards)
    expect(over).toContainEqual({ code: 'COUNT_OVER', message: '1枚多すぎます', cardIds: [] })
  })

  it('同じ番号を通常版3枚＋パラレル★2枚でOVER_FOUR（5枚）', () => {
    const over4 = makeCard({ id: 'OVER4' })
    const cards = [channel, over4, ...Array.from({ length: 45 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [
      entry('OVER4', 3, 'OVER4-C'),
      entry('OVER4', 2, 'OVER4-SR'),
      ...fillerEntries(45),
    ]
    const result = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    expect(result).toContainEqual({
      code: 'OVER_FOUR',
      message: 'カードOVER4（OVER4）が5枚入っています（4枚まで）',
      cardIds: ['OVER4'],
    })
  })

  it('クラスが違うカードを2種類でCLASS_MISMATCHが1件', () => {
    const wrong1 = makeCard({ id: 'WRONG1', classes: ['luna'] })
    const wrong2 = makeCard({ id: 'WRONG2', classes: ['luna'] })
    const cards = [channel, wrong1, wrong2, ...Array.from({ length: 48 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('WRONG1', 1), entry('WRONG2', 1), ...fillerEntries(48)]
    const result = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    const mismatch = result.filter((v) => v.code === 'CLASS_MISMATCH')
    expect(mismatch).toHaveLength(1)
    expect(mismatch[0].cardIds).toEqual(['WRONG1', 'WRONG2'])
  })

  it('名前の限定：合うチャンネルは違反なし、合わないチャンネルはLIMITED', () => {
    const nameLimited = makeCard({ id: 'NAMED', limited: { kind: 'name', value: 'LIVER-NAME' } })
    const cards = [channel, otherChannel, nameLimited, ...Array.from({ length: 49 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('NAMED', 1), ...fillerEntries(49)]

    const ok = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    expect(ok.some((v) => v.code === 'LIMITED')).toBe(false)

    const ng = checkDeck(makeDeck({ id: 'D', channelId: otherChannel.id, cards: deckCards }), cards)
    expect(ng).toContainEqual({ code: 'LIMITED', message: 'カードNAMEDは【限定】の条件を満たしていません', cardIds: ['NAMED'] })
  })

  it('タグの限定：合うチャンネルは違反なし、合わないチャンネルはLIMITED', () => {
    const tagLimited = makeCard({ id: 'TAGGED', limited: { kind: 'tag', value: 'ゲーマー' } })
    const cards = [channel, otherChannel, tagLimited, ...Array.from({ length: 49 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('TAGGED', 1), ...fillerEntries(49)]

    const ok = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    expect(ok.some((v) => v.code === 'LIMITED')).toBe(false)

    const ng = checkDeck(makeDeck({ id: 'D', channelId: otherChannel.id, cards: deckCards }), cards)
    expect(ng).toContainEqual({ code: 'LIMITED', message: 'カードTAGGEDは【限定】の条件を満たしていません', cardIds: ['TAGGED'] })
  })

  it('同じ#の限定（selfTag）：自分のタグとチャンネルのタグが1つでも共通すれば違反なし、共通しなければLIMITED', () => {
    const selfTagged = makeCard({ id: 'SELFTAG', tags: ['ゲーマー', '弾丸'], limited: { kind: 'selfTag', value: '' } })
    const cards = [channel, otherChannel, selfTagged, ...Array.from({ length: 49 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('SELFTAG', 1), ...fillerEntries(49)]

    const ok = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    expect(ok.some((v) => v.code === 'LIMITED')).toBe(false)

    const ng = checkDeck(makeDeck({ id: 'D', channelId: otherChannel.id, cards: deckCards }), cards)
    expect(ng).toContainEqual({ code: 'LIMITED', message: 'カードSELFTAGは【限定】の条件を満たしていません', cardIds: ['SELFTAG'] })
  })

  it('IRIS ONE を別々の番号で2枚入れるとIRIS_ONE', () => {
    const iris1 = makeCard({ id: 'IRIS1', irisOne: true })
    const iris2 = makeCard({ id: 'IRIS2', irisOne: true })
    const cards = [channel, iris1, iris2, ...Array.from({ length: 48 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('IRIS1', 1), entry('IRIS2', 1), ...fillerEntries(48)]
    const result = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    expect(result).toContainEqual({
      code: 'IRIS_ONE',
      message: 'IRIS ONEは合計1枚までです',
      cardIds: ['IRIS1', 'IRIS2'],
    })
  })

  it('チャンネル未選択はNO_CHANNELだけ出し、クラス・限定の判定はしない', () => {
    const wrongClass = makeCard({ id: 'WRONG', classes: ['luna'] })
    const limited = makeCard({ id: 'LIM', limited: { kind: 'tag', value: 'なし' } })
    const cards = [wrongClass, limited, ...Array.from({ length: 48 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('WRONG', 1), entry('LIM', 1), ...fillerEntries(48)]
    const result = checkDeck(makeDeck({ id: 'D', channelId: null, cards: deckCards }), cards)
    expect(result.some((v) => v.code === 'NO_CHANNEL')).toBe(true)
    expect(result.some((v) => v.code === 'CLASS_MISMATCH')).toBe(false)
    expect(result.some((v) => v.code === 'LIMITED')).toBe(false)
  })

  it('2クラスを持つチャンネル（ルナ＋コメット）なら、両クラスを混ぜてもCLASS_MISMATCHにならない', () => {
    const multiChannel = makeCard({ id: 'CH-MULTI', type: 'channel', classes: ['luna', 'comet'] })
    const lunaCard = makeCard({ id: 'LUNA-CARD', classes: ['luna'] })
    const cometCard = makeCard({ id: 'COMET-CARD', classes: ['comet'] })
    const cards = [multiChannel, lunaCard, cometCard, ...Array.from({ length: 48 }, (_, i) => makeCard({ id: `FILL-${i + 1}`, classes: ['luna'] }))]
    const deckCards = [entry('LUNA-CARD', 1), entry('COMET-CARD', 1), ...fillerEntries(48)]
    const result = checkDeck(makeDeck({ id: 'D', channelId: multiChannel.id, cards: deckCards }), cards)
    expect(result.some((v) => v.code === 'CLASS_MISMATCH')).toBe(false)
  })

  it('データにない番号を含むとUNKNOWN_CARD。50枚の数には含まれる', () => {
    const cards = [channel, ...Array.from({ length: 49 }, (_, i) => makeCard({ id: `FILL-${i + 1}` }))]
    const deckCards = [entry('GHOST', 1), ...fillerEntries(49)]
    const result = checkDeck(makeDeck({ id: 'D', channelId: channel.id, cards: deckCards }), cards)
    expect(result).toContainEqual({ code: 'UNKNOWN_CARD', message: 'データにないカードがあります（1枚）', cardIds: ['GHOST'] })
    expect(result.some((v) => v.code === 'COUNT_SHORT' || v.code === 'COUNT_OVER')).toBe(false)
  })
})

describe('canAddCard', () => {
  const normalCard = makeCard({ id: 'NORMAL' })
  const irisCard = makeCard({ id: 'IRIS', irisOne: true })

  it('チャンネル未選択なら入れられない', () => {
    const deck = makeDeck({ id: 'D', channelId: null })
    expect(canAddCard(deck, normalCard, [channel, normalCard])).toEqual({
      reason: 'NO_CHANNEL',
      message: '先にチャンネルを選んでください',
    })
  })

  it('チャンネルカードは入れられない', () => {
    const deck = makeDeck({ id: 'D', channelId: channel.id })
    expect(canAddCard(deck, otherChannel, [channel, otherChannel])).toEqual({
      reason: 'CHANNEL_CARD',
      message: 'チャンネルカードはメインデッキに入れられません',
    })
  })

  it('クラスが違えば入れられない', () => {
    const wrong = makeCard({ id: 'WRONG', classes: ['luna'] })
    const deck = makeDeck({ id: 'D', channelId: channel.id })
    expect(canAddCard(deck, wrong, [channel, wrong])).toEqual({
      reason: 'CLASS_MISMATCH',
      message: 'クラスが違います',
    })
  })

  it('限定の条件を満たさなければ入れられない', () => {
    const limited = makeCard({ id: 'LIM', limited: { kind: 'tag', value: 'なし' } })
    const deck = makeDeck({ id: 'D', channelId: channel.id })
    expect(canAddCard(deck, limited, [channel, limited])).toEqual({
      reason: 'LIMITED',
      message: '【限定】の条件を満たしていません',
    })
  })

  it('デッキが50枚なら入れられない', () => {
    const deck = makeDeck({ id: 'D', channelId: channel.id, cards: fillerEntries(50) })
    expect(canAddCard(deck, normalCard, [channel, normalCard])).toEqual({
      reason: 'DECK_FULL',
      message: 'デッキが50枚になっています',
    })
  })

  it('同じ番号がすでに4枚なら入れられない', () => {
    const deck = makeDeck({ id: 'D', channelId: channel.id, cards: [entry('NORMAL', 4)] })
    expect(canAddCard(deck, normalCard, [channel, normalCard])).toEqual({
      reason: 'OVER_FOUR',
      message: '4枚まで入っています',
    })
  })

  it('IRIS ONE がすでに1枚あれば、別のIRIS ONEは入れられない', () => {
    const otherIris = makeCard({ id: 'IRIS-OTHER', irisOne: true })
    const deck = makeDeck({ id: 'D', channelId: channel.id, cards: [entry('IRIS-OTHER', 1)] })
    expect(canAddCard(deck, irisCard, [channel, otherIris, irisCard])).toEqual({
      reason: 'IRIS_ONE_TAKEN',
      message: 'IRIS ONEはすでに1枚入っています',
    })
  })

  it('条件をすべて満たせば入れられる（null）', () => {
    const deck = makeDeck({ id: 'D', channelId: channel.id })
    expect(canAddCard(deck, normalCard, [channel, normalCard])).toBeNull()
  })

  it('理由が重なるときは表の上のものが返る（チャンネルカード兼クラス違い相当）', () => {
    const deck = makeDeck({ id: 'D', channelId: channel.id, cards: fillerEntries(50) })
    // チャンネルカード自体を入れようとすると、デッキが満杯でもCHANNEL_CARDが優先される
    expect(canAddCard(deck, otherChannel, [channel, otherChannel])?.reason).toBe('CHANNEL_CARD')
  })

  it('カラーカードは入れられない', () => {
    const colorCard = makeCard({ id: 'COLOR', type: 'color', classes: [], colors: ['R'] })
    const deck = makeDeck({ id: 'D', channelId: channel.id })
    expect(canAddCard(deck, colorCard, [channel, colorCard])).toEqual({
      reason: 'COLOR_CARD',
      message: 'カラーカードはデッキに入れられません',
    })
  })
})

describe('isCandidate', () => {
  it('チャンネルカードは候補から外す', () => {
    expect(isCandidate(channel, otherChannel)).toBe(false)
  })

  it('別クラスのカードは候補から外す', () => {
    const wrong = makeCard({ id: 'WRONG', classes: ['luna'] })
    expect(isCandidate(channel, wrong)).toBe(false)
  })

  it('限定が合わないカードは候補から外す', () => {
    const limited = makeCard({ id: 'LIM', limited: { kind: 'tag', value: 'なし' } })
    expect(isCandidate(channel, limited)).toBe(false)
  })

  it('同じクラスで限定条件も満たすカードは候補に出す', () => {
    const ok = makeCard({ id: 'OK' })
    expect(isCandidate(channel, ok)).toBe(true)
  })

  it('チャンネル未選択なら候補に出さない', () => {
    const ok = makeCard({ id: 'OK' })
    expect(isCandidate(null, ok)).toBe(false)
  })

  it('2クラスを持つチャンネル（ルナ＋コメット）は、どちらのクラスのカードも候補に出す', () => {
    const multiChannel = makeCard({ id: 'CH-MULTI', type: 'channel', classes: ['luna', 'comet'] })
    const lunaCard = makeCard({ id: 'LUNA-CARD', classes: ['luna'] })
    const cometCard = makeCard({ id: 'COMET-CARD', classes: ['comet'] })
    const solCard = makeCard({ id: 'SOL-CARD', classes: ['sol'] })
    expect(isCandidate(multiChannel, lunaCard)).toBe(true)
    expect(isCandidate(multiChannel, cometCard)).toBe(true)
    expect(isCandidate(multiChannel, solCard)).toBe(false)
  })

  it('カラーカードは候補から外す', () => {
    const colorCard = makeCard({ id: 'COLOR', type: 'color', classes: [], colors: ['R'] })
    expect(isCandidate(channel, colorCard)).toBe(false)
  })
})
