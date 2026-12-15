// デッキのルールチェック（docs/仕様_ルールチェック.md が正）
import type { Card } from '../types/card'
import type { Deck, DeckCardEntry } from '../types/deck'

const MAIN_DECK_SIZE = 50
const MAX_COPIES = 4

export type ViolationCode =
  | 'NO_CHANNEL'
  | 'INVALID_CHANNEL'
  | 'COUNT_SHORT'
  | 'COUNT_OVER'
  | 'OVER_FOUR'
  | 'CLASS_MISMATCH'
  | 'LIMITED'
  | 'IRIS_ONE'
  | 'CHANNEL_IN_MAIN'
  | 'COLOR_IN_MAIN'
  | 'UNKNOWN_CARD'

export interface Violation {
  code: ViolationCode
  message: string
  /** 関係するカード番号。無ければ空配列 */
  cardIds: string[]
}

export type CannotAddReason =
  | 'NO_CHANNEL'
  | 'CHANNEL_CARD'
  | 'COLOR_CARD'
  | 'CLASS_MISMATCH'
  | 'LIMITED'
  | 'DECK_FULL'
  | 'OVER_FOUR'
  | 'IRIS_ONE_TAKEN'

export interface CannotAddResult {
  reason: CannotAddReason
  message: string
}

const CANNOT_ADD_MESSAGE: Record<CannotAddReason, string> = {
  NO_CHANNEL: '先にチャンネルを選んでください',
  CHANNEL_CARD: 'チャンネルカードはメインデッキに入れられません',
  COLOR_CARD: 'カラーカードはデッキに入れられません',
  CLASS_MISMATCH: 'クラスが違います',
  LIMITED: '【限定】の条件を満たしていません',
  DECK_FULL: 'デッキが50枚になっています',
  OVER_FOUR: '4枚まで入っています',
  IRIS_ONE_TAKEN: 'IRIS ONEはすでに1枚入っています',
}

/** 全角半角と前後の空白をそろえてから比較するための正規化 */
function normalize(value: string): string {
  return value.normalize('NFKC').trim()
}

/** カードの【限定】条件を、選ばれたチャンネルが満たすか */
export function isLimitedSatisfied(card: Card, channel: Card | null): boolean {
  const limited = card.limited
  if (!limited) return true
  if (!channel) return false
  if (limited.kind === 'name') {
    const value = normalize(limited.value)
    return channel.relatedLivers.some((id) => normalize(id) === value)
  }
  if (limited.kind === 'tag') {
    const value = normalize(limited.value)
    return channel.tags.some((tag) => normalize(tag) === value)
  }
  // selfTag（実物の「限定:同じ#」）: このカード自身のタグと、チャンネルのタグに1つでも共通するものがあればOK（暫定仕様。card.ts参照）
  return card.tags.some((tag) => channel.tags.some((cTag) => normalize(cTag) === normalize(tag)))
}

interface CardCount {
  cardId: string
  count: number
}

/** カード番号ごとに、印刷違いをすべて合わせて数える。デッキ内の並び順を保つ */
function countByCardId(entries: DeckCardEntry[]): CardCount[] {
  const order: string[] = []
  const counts = new Map<string, number>()
  for (const entry of entries) {
    if (!counts.has(entry.cardId)) order.push(entry.cardId)
    counts.set(entry.cardId, (counts.get(entry.cardId) ?? 0) + entry.count)
  }
  return order.map((cardId) => ({ cardId, count: counts.get(cardId) as number }))
}

/** デッキの違反の一覧を返す。違反がなければ空の配列 */
export function checkDeck(deck: Deck, cards: Card[]): Violation[] {
  const cardsById = new Map(cards.map((card) => [card.id, card]))
  const channelCard = deck.channelId ? cardsById.get(deck.channelId) : undefined
  const channel = channelCard?.type === 'channel' ? channelCard : null
  const counts = countByCardId(deck.cards)
  const violations: Violation[] = []

  if (!deck.channelId) {
    violations.push({ code: 'NO_CHANNEL', message: 'チャンネルが選ばれていません', cardIds: [] })
  } else if (!channel) {
    violations.push({ code: 'INVALID_CHANNEL', message: 'チャンネル枠に有効なチャンネルカードがありません', cardIds: [deck.channelId] })
  }

  const totalCount = counts.reduce((sum, entry) => sum + entry.count, 0)
  if (totalCount < MAIN_DECK_SIZE) {
    violations.push({
      code: 'COUNT_SHORT',
      message: `あと${MAIN_DECK_SIZE - totalCount}枚足りません`,
      cardIds: [],
    })
  } else if (totalCount > MAIN_DECK_SIZE) {
    violations.push({
      code: 'COUNT_OVER',
      message: `${totalCount - MAIN_DECK_SIZE}枚多すぎます`,
      cardIds: [],
    })
  }

  for (const { cardId, count } of counts) {
    if (count > MAX_COPIES) {
      const card = cardsById.get(cardId)
      violations.push({
        code: 'OVER_FOUR',
        message: `${card ? card.name : '不明なカード'}（${cardId}）が${count}枚入っています（4枚まで）`,
        cardIds: [cardId],
      })
    }
  }

  if (channel) {
    const classMismatchIds: string[] = []
    for (const { cardId } of counts) {
      const card = cardsById.get(cardId)
      if (!card || card.type === 'channel' || card.type === 'color') continue
      if (channel && !card.classes.some((c) => channel.classes.includes(c))) classMismatchIds.push(cardId)
    }
    if (classMismatchIds.length > 0) {
      violations.push({
        code: 'CLASS_MISMATCH',
        message: 'チャンネルとクラスが違うカードがあります',
        cardIds: classMismatchIds,
      })
    }

    for (const { cardId } of counts) {
      const card = cardsById.get(cardId)
      if (!card || card.type === 'channel' || card.type === 'color') continue
      if (!isLimitedSatisfied(card, channel)) {
        violations.push({
          code: 'LIMITED',
          message: `${card.name}は【限定】の条件を満たしていません`,
          cardIds: [cardId],
        })
      }
    }
  }

  const irisOneEntries = counts.filter(({ cardId }) => cardsById.get(cardId)?.irisOne)
  const irisOneTotal = irisOneEntries.reduce((sum, entry) => sum + entry.count, 0)
  if (irisOneTotal >= 2) {
    violations.push({
      code: 'IRIS_ONE',
      message: 'IRIS ONEは合計1枚までです',
      cardIds: irisOneEntries.map((entry) => entry.cardId),
    })
  }

  const channelInMainIds = counts
    .filter(({ cardId }) => cardsById.get(cardId)?.type === 'channel')
    .map(({ cardId }) => cardId)
  if (channelInMainIds.length > 0) {
    violations.push({
      code: 'CHANNEL_IN_MAIN',
      message: 'チャンネルカードはメインデッキに入れられません',
      cardIds: channelInMainIds,
    })
  }

  const colorInMainIds = counts.filter(({ cardId }) => cardsById.get(cardId)?.type === 'color').map(({ cardId }) => cardId)
  if (colorInMainIds.length) {
    violations.push({ code: 'COLOR_IN_MAIN', message: 'カラーカードはメインデッキに入れられません', cardIds: colorInMainIds })
  }

  const unknownCardIds = counts.filter(({ cardId }) => !cardsById.has(cardId)).map(({ cardId }) => cardId)
  if (unknownCardIds.length > 0) {
    violations.push({
      code: 'UNKNOWN_CARD',
      message: `データにないカードがあります（${unknownCardIds.length}枚）`,
      cardIds: unknownCardIds,
    })
  }

  return violations
}

/** カードを1枚入れられるか。入れられなければ理由を返し、入れられれば null */
export function canAddCard(deck: Deck, card: Card, cards: Card[]): CannotAddResult | null {
  const cardsById = new Map(cards.map((c) => [c.id, c]))
  const channel = deck.channelId ? (cardsById.get(deck.channelId) ?? null) : null

  if (!deck.channelId) {
    return { reason: 'NO_CHANNEL', message: CANNOT_ADD_MESSAGE.NO_CHANNEL }
  }
  if (card.type === 'channel') {
    return { reason: 'CHANNEL_CARD', message: CANNOT_ADD_MESSAGE.CHANNEL_CARD }
  }
  if (card.type === 'color') {
    return { reason: 'COLOR_CARD', message: CANNOT_ADD_MESSAGE.COLOR_CARD }
  }
  if (channel && !card.classes.some((c) => channel.classes.includes(c))) {
    return { reason: 'CLASS_MISMATCH', message: CANNOT_ADD_MESSAGE.CLASS_MISMATCH }
  }
  if (!isLimitedSatisfied(card, channel)) {
    return { reason: 'LIMITED', message: CANNOT_ADD_MESSAGE.LIMITED }
  }

  const totalCount = deck.cards.reduce((sum, entry) => sum + entry.count, 0)
  if (totalCount >= MAIN_DECK_SIZE) {
    return { reason: 'DECK_FULL', message: CANNOT_ADD_MESSAGE.DECK_FULL }
  }

  const currentCount = deck.cards
    .filter((entry) => entry.cardId === card.id)
    .reduce((sum, entry) => sum + entry.count, 0)
  if (currentCount >= MAX_COPIES) {
    return { reason: 'OVER_FOUR', message: CANNOT_ADD_MESSAGE.OVER_FOUR }
  }

  if (card.irisOne) {
    const hasIrisOne = deck.cards.some((entry) => entry.count > 0 && cardsById.get(entry.cardId)?.irisOne)
    if (hasIrisOne) {
      return { reason: 'IRIS_ONE_TAKEN', message: CANNOT_ADD_MESSAGE.IRIS_ONE_TAKEN }
    }
  }

  return null
}

/** チャンネルに対して、このカードを候補に出してよいか */
export function isCandidate(channel: Card | null, card: Card): boolean {
  if (card.type === 'channel' || card.type === 'color') return false
  if (!channel) return false
  if (!card.classes.some((c) => channel.classes.includes(c))) return false
  return isLimitedSatisfied(card, channel)
}
