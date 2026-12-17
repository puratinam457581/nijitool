import type { Card, Color } from '../../types/card'
import type { Deck } from '../../types/deck'
import { checkDeck } from '../ruleCheck'
import { battleStatus, battleStatuses, colors, type Effect, type Step, type Timing, type Zone } from './definition'

export type Side = 0 | 1
export const sides: Side[] = [0, 1]
export const other = (side: Side): Side => side === 0 ? 1 : 0
export const phases = {
  setup: '引き直し', turnStart: 'ターン開始', start: 'スタートフェイズ', main: 'メインフェイズ',
  action: 'アクションフェイズ', set: 'セットフェイズ', end: 'エンドフェイズ',
} as const
export type Phase = keyof typeof phases
export type PlayPhase = Exclude<Phase, 'setup' | 'turnStart'>
export interface Piece {
  id: string
  cardId?: string
  printingId?: string
  color?: Color
  owner: Side
  zone: Zone
  rested: boolean
  faceUp: boolean
  visit: number
  entered: number
  power: number
  extraColors: Color[]
  blockDisabled: boolean
  callDisabled?: boolean
  attackDisabled?: boolean
  protectFromEffectLog?: boolean
  skipReady?: number
}
export interface Player {
  name: string
  turns: number
  zones: Record<Zone, string[]>
  line: (string | null)[]
}

export interface Occurrence {
  effectOwner?: Side
  timing: Timing
  piece?: string
  target?: string
  side: Side
  color?: Color
  from?: Zone
  to?: Zone
}

export interface Job {
  source: string
  visit: number
  effect: Effect
  event: Occurrence
  side: Side
  subjectAtEvent?: Target
  targetAtEvent?: Target
}

export interface Target {
  id: string
  zone: Zone
  visit: number
  level?: number
  power: number
}

export interface Flow {
  job: Job
  steps: Step[]
  costs: boolean
  selections: Record<string, Target[]>
  results: Record<string, number>
  declaredColor?: Color
  views: { ids: string[]; sides: Side[] }[]
}

export interface Combat {
  actor: Target
  target?: Target
  call: boolean
  cancelled: boolean
  bonuses?: Record<string, number>
}

export type Task =
  | { kind: 'phase'; phase: PlayPhase }
  | { kind: 'turn' }
  | { kind: 'startActions' }
  | { kind: 'readyStart' }
  | { kind: 'passTurn' }
  | { kind: 'use'; id: string; costs: string[] }
  | { kind: 'finishCombat' }

export interface Option {
  key: string
  label: string
  piece?: string
  detail?: string
}

export type Resume =
  | { kind: 'replaceLoss' }
  | { kind: 'comparePower' }
  | { kind: 'mulligan' }
  | { kind: 'cost'; source: string; fieldMustLeave: boolean }
  | { kind: 'attack'; source: string }
  | { kind: 'block' }
  | { kind: 'call'; actor: Target }
  | { kind: 'job'; jobs: Job[] }
  | { kind: 'accept'; job: Job }
  | { kind: 'pick'; step: Extract<Step, { kind: 'pick' }> }
  | { kind: 'move'; step: Extract<Step, { kind: 'move' }>; targets: Target[]; each?: boolean }
  | { kind: 'order'; step: Extract<Step, { kind: 'move' }>; targets: Target[] }
  | { kind: 'specialCall'; actor: Target }
  | { kind: 'declareColor' }
  | { kind: 'acknowledge' }

export interface Pending {
  side: Side
  prompt: string
  options: Option[]
  min: number
  max: number
  ordered?: boolean
  reason?: string
  resume: Resume
}

export interface BattleState {
  players: [Player, Player]
  cards: Record<string, Card>
  pieces: Record<string, Piece>
  seed: number
  first: Side
  turn: Side
  number: number
  phase: Phase
  setupSide: Side
  setUsed: boolean
  used: string[]
  tasks: Task[]
  jobs: Job[][]
  flow?: Flow
  pending?: Pending
  combat?: Combat
  winner?: { side: Side; reason: string }
  log: string[]
  logCards?: Record<number, string[]>
  logSections: LogSection[]
  error?: string
  practice?: boolean
}

interface LogSection {
  index: number
  kind: 'phase' | 'action'
  title: string
}

export function beginLogSection(state: BattleState, kind: LogSection['kind'], title: string) {
  state.logSections.push({ index: state.log.length, kind, title })
}

export interface Session {
  state: BattleState
  history: BattleState[]
  future?: BattleState[]
}

export function deckProblems(deck: Deck, cards: Card[]): string[] {
  const problems = checkDeck(deck, cards).map((item) => item.message)
  const catalog = new Map(cards.map((card) => [card.id, card]))
  if (deck.cards.some((entry) => !Number.isInteger(entry.count) || entry.count < 1)) problems.push('不正な枚数のカードがあります')
  const used = new Set([deck.channelId, ...deck.cards.map((entry) => entry.cardId)])
  for (const id of used) {
    const card = id ? catalog.get(id) : undefined
    if (!card) continue
    const status = battleStatus(card)
    if (status === 'missing' || status === 'ruling') problems.push(card.name + '（' + card.id + '）— ' + battleStatuses[status])
    if (card.type !== 'channel' && card.type !== 'color' && (!Number.isSafeInteger(card.level) || card.level! < 0)) {
      problems.push(card.name + ' — Lvが未登録です')
    }
    if (card.type === 'liver' && !Number.isFinite(card.power)) problems.push(card.name + ' — パワーが未登録です')
  }
  return problems
}

export function makeState(cards: Card[], names: [string, string], first: Side, seed: number): BattleState {
  const player = (name: string): Player => ({
    name, turns: 0, line: Array.from({ length: 7 }, () => null),
    zones: { deck: [], hand: [], field: [], set: [], stage: [], log: [], channel: [], under: [], stageUnder: [], line: [], rainbow: [] },
  })
  return {
    players: [player(names[0]), player(names[1])],
    cards: Object.fromEntries(cards.map((card) => [card.id, card])),
    pieces: {}, seed: seed >>> 0 || 1, first, turn: first, number: 0,
    phase: 'setup', setupSide: first, used: [], setUsed: false,
    jobs: [], tasks: [], log: [], logSections: [],
  }
}

export function addPiece(state: BattleState, owner: Side, zone: Zone, data: Partial<Pick<Piece, 'cardId' | 'printingId' | 'color'>>): Piece {
  const id = 'card-' + Object.keys(state.pieces).length
  const piece: Piece = {
    ...data, id, owner, zone, faceUp: zone !== 'line' && zone !== 'deck' && zone !== 'set' && zone !== 'hand',
    rested: false, visit: 0, entered: 0, power: 0, extraColors: [], blockDisabled: false,
  }
  state.pieces[id] = piece
  state.players[owner].zones[zone].push(id)
  return piece
}

export function shuffle(state: BattleState, cards: string[]): void {
  for (let index = cards.length - 1; index > 0; index--) {
    // 種を対戦状態に含め、引き直しを取り消しても同じ結果を再現する。
    state.seed ^= state.seed << 13
    state.seed ^= state.seed >>> 17
    state.seed ^= state.seed << 5
    state.seed >>>= 0
    const pick = Math.floor(state.seed / 4294967296 * (index + 1))
    ;[cards[index], cards[pick]] = [cards[pick], cards[index]]
  }
}

export function buildDeck(state: BattleState, side: Side, deck: Deck) {
  const channel = state.cards[deck.channelId!]
  addPiece(state, side, 'channel', {
    cardId: channel.id,
    printingId: deck.channelPrintingId ?? channel.printings[0]?.printingId,
  })
  for (const entry of deck.cards) {
    for (let index = 0; index < entry.count; index++) addPiece(state, side, 'deck', entry)
  }
  const player = state.players[side]
  shuffle(state, player.zones.deck)
  for (const color of colors) {
    const art = Object.values(state.cards).find((card) => card.type === 'color' && card.colors[0] === color)
    addPiece(state, side, 'line', { color, cardId: art?.id, printingId: art?.printings[0]?.printingId })
  }
  shuffle(state, player.zones.line)
  player.line = [...player.zones.line]
}

export function cardFor(state: BattleState, piece: Piece): Card | undefined {
  return piece.cardId ? state.cards[piece.cardId] : undefined
}

export function levelOf(state: BattleState, piece: Piece): number | undefined {
  const card = cardFor(state, piece)
  return (piece.zone === 'deck' && card?.battle?.deckLevel !== undefined) ? card.battle.deckLevel : card?.level
}

export function powerOf(state: BattleState, piece: Piece): number {
  const card = cardFor(state, piece)
  let power = (card?.power ?? 0) + piece.power + (state.combat?.bonuses?.[piece.id] ?? 0)
  if (piece.zone !== 'field' || !card) return power
  const allies = state.players[piece.owner].zones.field.map(id => state.pieces[id])
  for (const ally of allies) {
    const battle = cardFor(state, ally)?.battle
    if (battle?.status !== 'ready') continue
    if (state.turn === ally.owner && ally.id !== piece.id) power += battle.ownTurnAllyPower ?? 0
    const ability = battle.passive
    if (!ability) continue
    if (ability.minLevel !== undefined) {
      if (ally === piece && allies.some(member => {
        const candidate = cardFor(state, member)
        return candidate?.tags.includes(ability.tag) && (candidate.level ?? 0) >= ability.minLevel!
      })) power += ability.amount
    } else if (ally.rested && state.turn !== ally.owner && card.tags.includes(ability.tag) && card.name !== ability.exceptName) {
      power += ability.amount
    }
  }
  return power
}

export function colorsOf(state: BattleState, piece: Piece): Color[] {
  return piece.color ? [piece.color] : [...new Set([...(cardFor(state, piece)?.colors ?? []), ...piece.extraColors])]
}

export function labelOf(state: BattleState, piece: Piece): string {
  if (piece.color) return piece.faceUp ? piece.color + 'のカラー' : '裏向きのカラー'
  return cardFor(state, piece)?.name ?? 'カード'
}

export const isInPlay = (zone: Zone) => zone === 'field' || zone === 'stage' || zone === 'channel'
export const isPublic = (piece: Piece) => piece.zone !== 'hand' && piece.zone !== 'deck' && piece.faceUp

export function snapshot(state: BattleState, id: string): Target {
  const piece = state.pieces[id]
  return { id, zone: piece.zone, visit: piece.visit, level: levelOf(state, piece), power: powerOf(state, piece) }
}

export function stillThere(state: BattleState, target?: Target): boolean {
  const piece = target && state.pieces[target.id]
  return !!piece && piece.zone === target!.zone && piece.visit === target!.visit
}

export function choose(state: BattleState, side: Side, prompt: string, options: Option[], min: number, max: number, resume: Resume, ordered = false, reason?: string) {
  state.pending = { side, prompt, options, min, max, resume, ordered, reason }
}

export const option = (key: string, label: string) => ({ key, label })

export function pieceOption(state: BattleState, id: string, viewer: Side): Option {
  const piece = state.pieces[id]
  const seen = state.flow?.views.some((view) => view.sides.includes(viewer) && view.ids.includes(id))
  const visible = isPublic(piece) || seen || (piece.owner === viewer && (piece.zone === 'hand' || piece.zone === 'set'))
  const position = piece.zone === 'line' ? state.players[piece.owner].line.indexOf(id) + 1 : 0
  const label = visible ? labelOf(state, piece) : piece.zone === 'line' ? '裏向きのカラー' : '裏向きのカード'
  const lv = visible ? levelOf(state, piece) : undefined
  const detail = lv === undefined ? undefined : 'Lv' + lv + (cardFor(state, piece)?.type === 'liver' ? ' · ' + powerOf(state, piece) : '')
  return { key: id, piece: id, label: position ? position + '番 · ' + label : label, detail }
}


