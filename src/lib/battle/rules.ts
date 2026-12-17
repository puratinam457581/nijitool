import { timings, zones, type Condition, type Filter, type Selection, type Zone } from './definition'
import {
  cardFor, colorsOf, isInPlay, isPublic, labelOf, levelOf, other, powerOf, snapshot, stillThere,
  type BattleState, type Flow, type Job, type Occurrence, type Piece, type Side, type Target,
} from './state'

export function relative(side: Side, who: 'own' | 'other'): Side {
  return who === 'own' ? side : other(side)
}

function equal(a: string, b: string): boolean {
  return a.normalize('NFKC').trim() === b.normalize('NFKC').trim()
}

export function matches(state: BattleState, piece: Piece, filter: Filter, source: Piece): boolean {
  const card = cardFor(state, piece)
  const level = levelOf(state, piece)
  const sourceTags = cardFor(state, source)?.tags ?? []
  if (filter.orEvent && card?.type === 'event') return true
  return (!filter.type || (piece.color ? 'color' : card?.type) === filter.type)
    && (!filter.name || !!card && (equal(card.name, filter.name) || !!filter.alternateName && equal(card.name, filter.alternateName)))
    && (!filter.exceptName || !card || !equal(card.name, filter.exceptName))
    && (!filter.tag || !!card?.tags.some((tag) => equal(tag, filter.tag!) || !!filter.alternateTag && equal(tag, filter.alternateTag)))
    && (filter.minBasePower === undefined || (card?.power ?? 0) >= filter.minBasePower)
    && (!filter.sharedColor || ((!piece.color || piece.faceUp) && colorsOf(state, piece).some(color => colorsOf(state, source).includes(color))))
    && (!filter.sharedTag || !!card?.tags.some((tag) => sourceTags.some((sourceTag) => equal(sourceTag, tag))))
    && (!filter.otherThanSource || piece.id !== source.id)
    && (!filter.color || (!piece.color || piece.faceUp) && colorsOf(state, piece).includes(filter.color))
    && (!filter.exceptColor || (!piece.color || piece.faceUp) && !colorsOf(state, piece).includes(filter.exceptColor))
    && (filter.minLevel === undefined || level !== undefined && level >= filter.minLevel)
    && (filter.maxLevel === undefined || level !== undefined && level <= filter.maxLevel)
    && (filter.maxPower === undefined || powerOf(state, piece) <= filter.maxPower)
    && (!filter.facing || (filter.facing === 'rested') === piece.rested)
    && (!filter.face || (filter.face === 'up') === piece.faceUp)
}

export function refs(state: BattleState, flow: Flow, ref: string): Target[] {
  if (Object.hasOwn(flow.selections, ref)) return flow.selections[ref]
  const id = ref === '@self' ? flow.job.source : ref === '@event' ? flow.job.event.piece : ref === '@target' ? flow.job.event.target : undefined
  return id && state.pieces[id] ? [snapshot(state, id)] : []
}

export function query(state: BattleState, flow: Flow, filter: Selection): string[] {
  const source = state.pieces[flow.job.source]
  const side = relative(flow.job.side, filter.side)
  const pool = filter.from
    ? refs(state, flow, filter.from).filter((item) => stillThere(state, item)).map((item) => item.id)
    : filter.zones.filter((zone) => zone !== 'deck').flatMap((zone) => state.players[side].zones[zone])
  const spent = filter.combinedWith ? refs(state, flow, filter.combinedWith).reduce((sum, item) => sum + (item.level ?? 0), 0) : 0
  const exclude = filter.exclude ? refs(state, flow, filter.exclude).map((target) => target.id) : []
  const referenceLevel = filter.levelFrom ? refs(state, flow, filter.levelFrom)[0]?.level : undefined
  if (filter.levelFrom && referenceLevel === undefined) return []
  const referenceTags = filter.sharedTagFrom
    ? refs(state, flow, filter.sharedTagFrom).flatMap(target => cardFor(state, state.pieces[target.id])?.tags ?? [])
    : undefined
  return pool.filter((id) => {
    const piece = state.pieces[id]
    if (referenceLevel !== undefined && levelOf(state, piece) !== referenceLevel + (filter.levelOffset ?? 0)) return false
    if (referenceTags && !cardFor(state, piece)?.tags.some(tag => referenceTags.some(reference => equal(tag, reference)))) return false
    if (filter.levelBudget !== undefined && spent + (levelOf(state, piece) ?? 0) > filter.levelBudget) return false
    return piece.owner === side && filter.zones.includes(piece.zone) && !exclude.includes(id) && matches(state, piece, filter, source)
  })
}

export function conditionMet(state: BattleState, flow: Flow, condition: Condition): boolean {
  switch (condition.kind) {
    case 'count': return query(state, flow, condition.query).length >= condition.minimum
    case 'did': return (flow.results[condition.step] ?? 0) >= condition.minimum
    case 'enteredThisTurn': return state.pieces[flow.job.source].entered === state.number
    case 'declaredColor': return !!flow.declaredColor && refs(state, flow, condition.from).some(target => {
      const piece = state.pieces[target.id]
      return stillThere(state, target) && piece.faceUp && piece.color === flow.declaredColor
    })
    case 'sameLevel': {
      const targets = refs(state, flow, condition.from)
      const required = condition.level ?? targets[0]?.level
      return targets.length >= condition.minimum && required !== undefined && targets.every(target => target.level === required)
    }
  }
}

export function toFlow(state: BattleState, job: Job): Flow {
  const remember = (id?: string) => id ? [snapshot(state, id)] : []
  return {
    job, steps: [...(job.effect.costs?.length ? job.effect.costs : job.effect.steps)], costs: !!job.effect.costs?.length,
    selections: {
      '@self': remember(job.source),
      '@event': job.subjectAtEvent ? [job.subjectAtEvent] : remember(job.event.piece),
      '@target': job.targetAtEvent ? [job.targetAtEvent] : remember(job.event.target),
    },
    results: {}, views: [],
  }
}

export function useKey(job: Job): string {
  return job.source + '/' + job.visit + '/' + job.effect.id
}

export function eligible(state: BattleState, job: Job): boolean {
  const piece = state.pieces[job.source]
  const outside = job.event.piece === job.source && (
    job.effect.timing === 'moved' || (job.effect.timing === 'event' || job.effect.timing === 'loseBattle') && piece.zone === 'log'
  )
  return piece.visit === job.visit && (isInPlay(piece.zone) || outside)
    && (!job.effect.once || !state.used.includes(useKey(job)))
    && (job.effect.conditions ?? []).every((condition) => conditionMet(state, toFlow(state, job), condition))
}

export function emit(state: BattleState, ...events: Occurrence[]): void {
  if (state.winner) return
  const jobs: Job[] = []
  for (const event of events) {
    for (const source of Object.values(state.pieces)) {
      const card = cardFor(state, source)
      if (card?.battle?.status !== 'ready') continue
      for (const effect of card.battle.effects) {
        if (effect.timing !== event.timing) continue
        if (effect.ownEffect && event.effectOwner !== source.owner) continue
        if (effect.requireAllFaceUp && state.players[other(source.owner)].zones.line.some(id => !state.pieces[id].faceUp)) continue
        if (effect.turn && state.turn !== relative(source.owner, effect.turn)) continue
        if (effect.fromZone && event.from !== effect.fromZone || effect.toZone && event.to !== effect.toZone) continue
        if (event.timing === 'trigger' && (source.owner !== event.side || source.owner === state.turn || effect.triggerColor !== event.color)) continue
        const subject = effect.subject ?? (event.piece && event.timing !== 'trigger' ? 'self' : 'any')
        if (subject === 'self' && event.piece !== source.id
          || subject === 'own' && event.side !== source.owner
          || subject === 'other' && event.side === source.owner) continue
        const piece = event.piece ? state.pieces[event.piece] : undefined
        if (effect.subjectFilter && (!piece || !matches(state, piece, effect.subjectFilter, source))) continue
        const target = event.target ? state.pieces[event.target] : undefined
        if (effect.eventTarget && (!target || !matches(state, target, effect.eventTarget, source))) continue
        const job = {
          source: source.id, visit: source.visit, effect, event, side: source.owner,
          subjectAtEvent: piece && snapshot(state, piece.id),
          targetAtEvent: target && snapshot(state, target.id),
        }
        if (effect.firstOnly) {
          const key = 'first/' + useKey(job)
          if (state.used.includes(key)) continue
          state.used.push(key)
        }
        if (eligible(state, job)) jobs.push(job)
      }
    }
  }
  if (jobs.length) state.jobs.push(jobs)
}

export function jobLabel(state: BattleState, job: Job): string {
  const source = state.pieces[job.source]
  const label = isPublic(source) ? labelOf(state, source) + ' — ' + job.effect.label : '非公開カードの効果'
  return label + '（' + timings[job.event.timing] + '）'
}

export function decideWinner(state: BattleState, side: Side, reason: string): void {
  state.winner = { side, reason }
  state.log.push(state.players[side].name + 'の勝利 — ' + reason)
  state.pending = undefined
  state.combat = undefined
  state.flow = undefined
  state.tasks = []
  state.jobs = []
}

function checkDeckOut(state: BattleState, side: Side) {
  if (state.practice || state.players[side].zones.deck.length !== 0) return
  const rival = other(side)
  const winner = state.players[side].zones.rainbow.length < state.players[rival].zones.rainbow.length ? side : rival
  decideWinner(state, winner, state.players[side].name + 'の山札が0枚')
}

export function canMove(state: BattleState, piece: Piece, to: Zone, effectOwner?: Side): boolean {
  if (to === 'log' && piece.zone === 'field' && piece.protectFromEffectLog && effectOwner === other(piece.owner)) return false
  if (piece.zone === to) return to === 'deck'
  if (piece.color) return piece.zone === 'line' && to === 'rainbow' && piece.faceUp
  if (to === 'line' || to === 'rainbow' || to === 'channel' || piece.zone === 'channel') return false
  if (to === 'stageUnder') return state.players[piece.owner].zones.stage.length > 0 && piece.zone !== 'stage'
  if (to === 'field') return cardFor(state, piece)?.type === 'liver' && state.players[piece.owner].zones.field.length < 5
  if (to === 'stage') return cardFor(state, piece)?.type === 'stage'
  return true
}

export function movePiece(state: BattleState, id: string, to: Zone, position: 'top' | 'bottom' = 'bottom', rested = false, events: Occurrence[] = [], logMovement = true, effectOwner?: Side): boolean {
  const piece = state.pieces[id]
  if (state.winner || !canMove(state, piece, to, effectOwner)) return false
  const player = state.players[piece.owner]
  const from = piece.zone
  if ((to === 'stage' || to === 'set') && player.zones[to].length) {
    movePiece(state, player.zones[to][0], 'log', 'bottom', false, events, true, effectOwner)
  }
  if (from === 'stage') {
    for (const attached of [...player.zones.stageUnder]) movePiece(state, attached, 'log', 'bottom', false, events, true, effectOwner)
  }
  player.zones[from] = player.zones[from].filter((entry) => entry !== id)
  if (position === 'top') player.zones[to].unshift(id)
  else player.zones[to].push(id)
  if (from === to) return true

  if (from === 'line') player.line = player.line.map((entry) => entry === id ? null : entry)
  const wasPublic = isPublic(piece)
  // 領域が変わったカードは以前の対象と区別する。
  piece.visit += 1
  piece.zone = to
  piece.faceUp = to !== 'deck' && to !== 'hand' && to !== 'set'
  piece.rested = rested
  piece.power = 0
  piece.extraColors = []
  piece.blockDisabled = false
  piece.callDisabled = false
  piece.attackDisabled = false
  piece.protectFromEffectLog = undefined
  piece.skipReady = undefined
  piece.entered = isInPlay(to) ? state.number : 0
  if (logMovement) state.log.push((wasPublic || isPublic(piece) ? labelOf(state, piece) : 'カード1枚') + 'を' + zones[from] + 'から' + zones[to] + 'へ')
  events.push({ timing: 'moved', piece: id, side: piece.owner, from, to, effectOwner })
  if (to === 'field' || to === 'stage') events.push({ timing: 'enter', piece: id, side: piece.owner, from, to, effectOwner })
  if (from === 'deck') checkDeckOut(state, piece.owner)
  if (to === 'rainbow' && player.zones.rainbow.length === 7) decideWinner(state, other(piece.owner), player.name + 'のにじエリアが7枚')
  return true
}

export function reveal(state: BattleState, id: string, events: Occurrence[]): void {
  const piece = state.pieces[id]
  if (piece.zone !== 'line' || piece.faceUp || !piece.color) return
  piece.faceUp = true
  state.log.push(state.players[piece.owner].name + 'の' + labelOf(state, piece) + 'を公開')
  events.push({ timing: 'trigger', piece: id, side: piece.owner, color: piece.color })
}

export function turnPiece(state: BattleState, id: string, rested: boolean, events: Occurrence[]): boolean {
  const piece = state.pieces[id]
  if ((piece.zone !== 'field' && piece.zone !== 'stage') || piece.rested === rested) return false
  piece.rested = rested
  state.log.push(labelOf(state, piece) + 'を' + (rested ? 'ヨコ' : 'タテ') + 'にする')
  if (!rested) events.push({ timing: 'ready', piece: id, side: piece.owner })
  return true
}

export function draw(state: BattleState, side: Side, count: number): void {
  const events: Occurrence[] = []
  const player = state.players[side]
  const drawable = Math.min(count, player.zones.deck.length)
  if (state.winner || drawable < 1) return
  state.log.push(player.name + 'が' + drawable + '枚ドロー')
  for (let index = 0; index < drawable && !state.winner; index++) {
    movePiece(state, player.zones.deck[0], 'hand', 'bottom', false, events, false)
  }
  emit(state, ...events)
}

