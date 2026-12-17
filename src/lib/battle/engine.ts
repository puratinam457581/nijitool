import { colors } from './definition'
import { colorOptions, executeStep, finishCost, finishPick, moveTargets, queueMove, resolveCall } from './effects'
import {
  draw, eligible, emit, jobLabel, movePiece, toFlow, turnPiece, useKey,
} from './rules'
import {
  addPiece, beginLogSection, buildDeck, cardFor, choose, deckProblems, labelOf, makeState, option, other, phases, pieceOption,
  powerOf, shuffle, sides, snapshot, stillThere,
  type BattleState, type Job, type Occurrence, type Phase, type Piece, type PlayPhase, type Session, type Side, type Task,
} from './state'
import type { Card } from '../../types/card'
import type { Deck } from '../../types/deck'

export type ActionKind = 'use' | 'attack' | 'call' | 'set' | 'activate'
export interface CardAction {
  kind: ActionKind
  source: string
  effect?: string
  label: string
}
export type Command =
  | { kind: 'action'; action: CardAction }
  | { kind: 'answer'; values: string[] }
  | { kind: 'endPhase' }
  | { kind: 'undo' }
  | { kind: 'redo' }

export function beginBattle(decks: [Deck, Deck], cards: Card[], first: Side, seed: number): Session {
  const problems = decks.flatMap((deck) => deckProblems(deck, cards).map((problem) => deck.name + ' — ' + problem))
  if (problems.length) throw new Error(problems.join('\n'))
  const state = makeState(cards, [decks[0].name, decks[1].name], first, seed)
  for (const side of sides) {
    buildDeck(state, side, decks[side])
    openingHand(state, side)
  }
  state.log.push(state.players[first].name + 'が先攻。先攻5枚・後攻7枚で準備完了')
  askMulligan(state)
  return { state, history: [] }
}

function openingHand(state: BattleState, side: Side) {
  const player = state.players[side]
  const count = side === state.first ? 5 : 7
  for (let index = 0; index < count; index++) movePiece(state, player.zones.deck[0], 'hand', 'bottom', false, [], false)
}

function askMulligan(state: BattleState) {
  choose(state, state.setupSide, '初手を引き直しますか？',
    [option('yes', 'すべて引き直す'), option('no', 'この手札で進める')], 1, 1, { kind: 'mulligan' })
}

function fillPractice(state: BattleState, card: Card): void {
  const sample: Card = {
    id: 'PRACTICE-LIVER', name: '練習用ライバー', nameKana: '', type: 'liver', classes: ['sol'],
    level: 1, power: 5000, colors: ['R', 'G'], tags: card.tags, keywords: [], text: '',
    triggerColors: [], relatedLivers: [], limited: null, irisOne: false, products: [], printings: [],
    battle: { version: 1, status: 'none', effects: [] },
  }
  state.cards[sample.id] = sample
  const deckSamples = Array.from({ length: 12 }, (_, index): Card => ({
    ...sample, id: sample.id + '-' + index, name: sample.name + (index + 1),
    level: (index % 3) + 1,
  }))
  for (const item of deckSamples) state.cards[item.id] = item
  for (const side of sides) {
    const player = state.players[side]
    for (const item of deckSamples) addPiece(state, side, 'deck', { cardId: item.id })
    for (let index = 0; index < 3; index++) addPiece(state, side, 'hand', { cardId: sample.id })
    addPiece(state, side, 'field', { cardId: sample.id }).rested = true
    addPiece(state, side, 'log', { cardId: sample.id })
    for (const color of colors) addPiece(state, side, 'line', { color })
    player.line = [...player.zones.line]
  }
}

export function startPractice(card: Card, effectId: string): Session {
  const effect = card.battle?.effects.find((entry) => entry.id === effectId)
  if (!effect) throw new Error('確認する効果を選んでください')
  const state = makeState([card], ['効果を試す側', '相手側'], 0, 1)
  state.practice = true
  state.turn = effect.turn === 'other' || effect.timing === 'trigger' ? 1 : 0
  state.number = 1
  state.phase = 'main'
  fillPractice(state, card)
  const zone = card.type === 'channel' ? 'channel' : card.type === 'stage' ? 'stage' : card.type === 'event' ? 'log' : 'field'
  const source = addPiece(state, 0, zone, { cardId: card.id, printingId: card.printings[0]?.printingId })
  source.entered = 1
  const subject = effect.subject === 'other' ? state.players[1].zones.field[0] : effect.subject === 'own' ? state.players[0].zones.field[0] : source.id
  state.jobs.push([{ source: source.id, visit: source.visit, side: 0, effect,
    event: { timing: effect.timing, side: state.pieces[subject].owner, piece: subject, target: state.players[1].zones.field[0], color: effect.triggerColor } }])
  state.log.push('練習用の盤面で「' + effect.label + '」の発動を試す')
  advance(state)
  return { state, history: [] }
}

function costCandidates(state: BattleState, source: Piece): string[] {
  const player = state.players[source.owner]
  return [...player.zones.hand, ...player.zones.field].filter((id) => id !== source.id)
}

function extraCost(state: BattleState, source: Piece, id: string) {
  const piece = state.pieces[id]
  const event = cardFor(state, source)
  const payer = cardFor(state, piece)
  return piece.zone === 'field' && event?.type === 'event' && payer?.battle?.doubleEventCost
    && payer.tags.some(tag => event.tags.includes(tag)) ? 1 : 0
}

function basicUse(state: BattleState, source: Piece): boolean {
  const card = cardFor(state, source)
  const level = card?.level
  if (!card || level === undefined || costCandidates(state, source).reduce((sum, id) => sum + 1 + extraCost(state, source, id), 0) < level) return false
  return card.type !== 'liver' || state.players[source.owner].zones.field.length < 5 || level > 0
}

export function cardActions(state: BattleState, id: string): CardAction[] {
  const piece = state.pieces[id]
  if (state.winner || state.pending || !piece || piece.owner !== state.turn) return []
  const card = cardFor(state, piece)
  if (!card) return []
  const actions: CardAction[] = []
  if (state.phase === 'main') {
    if ((piece.zone === 'hand' || piece.zone === 'set') && basicUse(state, piece)) {
      actions.push({ kind: 'use', source: id, label: card.type === 'event' ? 'イベントを使う' : '登場させる' })
    }
    if (piece.zone === 'field' || piece.zone === 'stage' || piece.zone === 'channel') {
      for (const effect of card.battle?.status === 'ready' ? card.battle.effects : []) {
        if (effect.timing !== 'main' || effect.turn === 'other') continue
        const job = mainJob(state, piece, effect.id)
        if (job && eligible(state, job)) actions.push({ kind: 'activate', source: id, effect: effect.id, label: effect.label })
      }
    }
  }
  if (state.phase === 'action' && piece.zone === 'field' && card.type === 'liver' && !piece.rested) {
    const opponent = state.players[other(piece.owner)]
    if (!piece.attackDisabled && opponent.zones.field.some((target) => state.pieces[target].rested)) actions.push({ kind: 'attack', source: id, label: '攻撃する' })
    if (!piece.callDisabled && opponent.zones.line.length) actions.push({ kind: 'call', source: id, label: 'カラーコールする' })
  }
  if (state.phase === 'set' && !state.setUsed && piece.zone === 'hand') {
    actions.push({ kind: 'set', source: id, label: 'セットする' })
  }
  return actions
}

function mainJob(state: BattleState, source: Piece, effectId: string): Job | undefined {
  const effect = cardFor(state, source)?.battle?.effects.find((entry) => entry.id === effectId)
  return effect ? { source: source.id, visit: source.visit, side: source.owner, effect,
    event: { timing: 'main', side: source.owner, piece: source.id } } : undefined
}

function useCard(state: BattleState, source: Piece) {
  const price = cardFor(state, source)!.level!
  const label = labelOf(state, source)
  const player = state.players[source.owner]
  const fieldMustLeave = cardFor(state, source)?.type === 'liver' && player.zones.field.length === 5
  state.logCards ??= {}
  state.logCards[state.log.length] = [source.id]
  state.log.push(player.name + 'が' + label + 'の使用を宣言（Lv' + price + '）')
  if (price) {
    const candidates = fieldMustLeave && price === 1 ? player.zones.field : costCandidates(state, source)
    const doubles = candidates.filter(id => extraCost(state, source, id))
    const minimum = Math.max(Math.ceil(price / 2), price - doubles.length)
    choose(state, source.owner, doubles.length ? 'コストを' + price + '枚分選んでください（同じタグの対象は2枚分にもできます）' : 'コストとしてログに置くカードを' + price + '枚選んでください',
      candidates.map(id => {
        const option = pieceOption(state, id, source.owner)
        return doubles.includes(id) ? { ...option, label: option.label + '（2枚分可）' } : option
      }), minimum, price,
      { kind: 'cost', source: source.id, fieldMustLeave }, false, fieldMustLeave ? 'フィールドから1枚以上を選んでください' : undefined)
  } else state.tasks.push({ kind: 'use', id: source.id, costs: [] })
}

function placeUsedCard(state: BattleState, task: Extract<Task, { kind: 'use' }>) {
  const source = state.pieces[task.id]
  const card = cardFor(state, source)!
  const events: Occurrence[] = []
  if (task.costs.length) {
    state.logCards ??= {}
    state.logCards[state.log.length] = task.costs
    state.log.push('コスト — ' + task.costs.map((id) => labelOf(state, state.pieces[id])).join('、'))
    for (const id of task.costs) movePiece(state, id, 'log', 'bottom', false, events)
  }
  const zone = card.type === 'liver' ? 'field' : card.type === 'stage' ? 'stage' : 'log'
  movePiece(state, source.id, zone, 'bottom', false, events)
  if (card.type === 'event') events.push({ timing: 'event', piece: source.id, side: source.owner })
  emit(state, ...events)
}

function declare(state: BattleState, actor: Piece, target?: Piece) {
  const events: Occurrence[] = []
  turnPiece(state, actor.id, true, events)
  state.combat = { actor: snapshot(state, actor.id), target: target && snapshot(state, target.id), call: !target, cancelled: false }
  state.log.push(labelOf(state, actor) + (target ? 'が' + labelOf(state, target) + 'に攻撃を宣言' : 'がカラーコールを宣言'))
  const side = other(actor.owner)
  const blockers = state.players[side].zones.field.filter((id) => {
    const piece = state.pieces[id]
    const card = cardFor(state, piece)
    return !piece.rested && !piece.blockDisabled && card?.battle?.status === 'ready' && card.battle.blocker
  })
  if (blockers.length) {
    choose(state, side, '宣言時点でタテのブロッカーを使いますか？', blockers.map((id) => pieceOption(state, id, side)), 0, 1, { kind: 'block' })
  } else continueDeclaration(state)
}

function continueDeclaration(state: BattleState, blockerId?: string) {
  const combat = state.combat!
  const actor = state.pieces[combat.actor.id]
  const originalTarget = combat.target?.id
  const events: Occurrence[] = []
  if (blockerId) {
    turnPiece(state, blockerId, true, events)
    combat.target = snapshot(state, blockerId)
    state.log.push(labelOf(state, state.pieces[blockerId]) + 'がブロックを宣言')
  }
  if (combat.call) {
    events.push({ timing: 'call', piece: actor.id, side: actor.owner })
    events.push({ timing: 'called', piece: actor.id, side: other(actor.owner), target: blockerId })
  } else {
    events.push({ timing: 'attack', piece: actor.id, side: actor.owner, target: originalTarget })
    events.push({ timing: 'attacked', piece: originalTarget, side: other(actor.owner), target: actor.id })
  }
  state.tasks.push({ kind: 'finishCombat' })
  emit(state, ...events)
}

function finishCombat(state: BattleState, replacement?: string) {
  const combat = state.combat!
  if (!combat.target) state.combat = undefined
  if (combat.cancelled || !stillThere(state, combat.actor) || (combat.target && !stillThere(state, combat.target))) {
    state.combat = undefined
    state.log.push('宣言を取り消したか、対象が場を離れたため処理を中止')
    return
  }
  const actor = state.pieces[combat.actor.id]
  if (!combat.target) {
    const options = colorOptions(state, other(actor.owner), actor.owner)
    if (options.length) choose(state, actor.owner, '相手のカラーラインから1枚選んでください', options, 1, 1, { kind: 'call', actor: combat.actor })
    return
  }
  const target = state.pieces[combat.target.id]
  const difference = powerOf(state, actor) - powerOf(state, target)
  const tag = cardFor(state, target)?.battle?.replaceLossTag
  const key = 'replace/' + target.id + '/' + target.visit
  if (tag && difference >= 0 && !combat.call && !state.used.includes(key)) {
    state.used.push(key)
    const candidates = state.players[target.owner].zones.hand.filter(id => cardFor(state, state.pieces[id])?.tags.includes(tag))
    if (candidates.length) {
      choose(state, target.owner, '代わりに手札を1枚ログに置きますか？', candidates.map(id => pieceOption(state, id, target.owner)), 0, 1, { kind: 'replaceLoss' })
      return
    }
  }
  const events: Occurrence[] = []
  state.log.push(labelOf(state, actor) + '（' + powerOf(state, actor) + '）対 ' + labelOf(state, target) + '（' + powerOf(state, target) + '）' + (difference === 0 ? ' — 引き分け' : ' — ' + labelOf(state, difference > 0 ? actor : target) + 'の勝ち'))
  state.combat = undefined
  for (const [piece, power] of [[actor, difference], [target, -difference]] as const) {
    if (piece === target && replacement) {
      movePiece(state, replacement, 'log', 'bottom', false, events)
      state.log.push('手札を代わりにログに置き、ライバーを残しました')
      continue
    }
    if (power <= 0) movePiece(state, piece.id, 'log', 'bottom', false, events)
    if (power > 0) events.push({ timing: 'winBattle', piece: piece.id, side: piece.owner })
    else events.push({
      timing: 'loseBattle', piece: piece.id, side: piece.owner, from: 'field', to: 'log',
      target: power < 0 ? (piece === actor ? target.id : actor.id) : undefined,
    })
  }
  emit(state, ...events)
}

function enterPhase(state: BattleState, phase: PlayPhase) {
  state.phase = phase
  beginLogSection(state, 'phase', phases[phase])
  state.log.push(phases[phase])
  const events = {
    start: 'start', main: 'mainStart', action: 'actionStart', set: 'setStart', end: 'turnEnd',
  } as const
  emit(state, { timing: events[phase], side: state.turn })
  if (phase === 'start') state.tasks.push({ kind: 'startActions' }, { kind: 'readyStart' }, { kind: 'phase', phase: 'main' })
  if (phase === 'end') state.tasks.push({ kind: 'passTurn' })
}

function startTurn(state: BattleState) {
  state.number++
  const player = state.players[state.turn]
  player.turns++
  state.used = []
  state.setUsed = false
  const heading = 'ターン' + state.number + ' — ' + player.name
  beginLogSection(state, 'phase', heading)
  state.log.push(heading)
  if (player.turns === 1) state.log.push('各側の初ターンはスタートフェイズを省略')
  state.phase = 'turnStart'
  state.tasks.push({ kind: 'phase', phase: player.turns === 1 ? 'main' : 'start' })
  emit(state, { timing: 'turnStart', side: state.turn })
}

function readyAtStart(state: BattleState) {
  const player = state.players[state.turn]
  const events: Occurrence[] = []
  for (const id of [...player.zones.field, ...player.zones.stage]) {
    const piece = state.pieces[id]
    if (piece.skipReady !== undefined && piece.skipReady <= player.turns) {
      state.log.push(labelOf(state, piece) + 'は効果によりタテに戻らない')
      piece.skipReady = undefined
    } else turnPiece(state, id, false, events)
  }
  emit(state, ...events)
}

function runTask(state: BattleState, task: Task) {
  switch (task.kind) {
    case 'phase': return enterPhase(state, task.phase)
    case 'turn': return startTurn(state)
    case 'startActions':
      return draw(state, state.turn, Math.max(1, 5 - state.players[state.turn].zones.hand.length))
    case 'readyStart': return readyAtStart(state)
    case 'passTurn':
      for (const piece of Object.values(state.pieces)) {
        piece.power = 0
        piece.extraColors = []
        piece.blockDisabled = false
        piece.callDisabled = false
        piece.attackDisabled = false
        piece.protectFromEffectLog = undefined
      }
      state.turn = other(state.turn)
      return startTurn(state)
    case 'use': return placeUsedCard(state, task)
    case 'finishCombat': return finishCombat(state)
  }
}

function beginJob(state: BattleState, job: Job) {
  if (job.effect.optional) {
    choose(state, job.side, jobLabel(state, job) + 'を使いますか？',
      [option('yes', '発動する'), option('no', '見送る')], 1, 1, { kind: 'accept', job })
    return
  }
  acceptJob(state, job)
}

function acceptJob(state: BattleState, job: Job) {
  state.log.push(jobLabel(state, job) + 'を発動')
  state.flow = toFlow(state, job)
  if (job.effect.once && !state.flow.costs) state.used.push(useKey(job))
}

function runBatch(state: BattleState, batch: Job[]) {
  const jobs = batch.filter((job) => {
    if (eligible(state, job)) return true
    state.log.push(jobLabel(state, job) + ' — 発動元が場を離れたか、発動条件を満たさないため処理を省略')
    return false
  })
  const side = jobs.some((job) => job.side === state.turn) ? state.turn : other(state.turn)
  const choices = jobs.filter((job) => job.side === side)
  if (!choices.length) return
  if (choices.length === 1) {
    const job = choices[0]
    if (jobs.length > 1) state.jobs.unshift(jobs.filter((entry) => entry !== job))
    beginJob(state, job)
  } else {
    choose(state, side, '次に処理する効果を選んでください',
      jobs.flatMap((job, index) => job.side !== side ? [] : [option(String(index), jobLabel(state, job))]), 1, 1, { kind: 'job', jobs })
  }
}

function payCosts(state: BattleState) {
  const { cards, ...match } = state
  const paying: BattleState = { ...structuredClone(match), cards }
  const flow = paying.flow!
  for (const step of flow.steps) {
    executeStep(paying, flow, step)
    if (paying.winner) {
      Object.assign(state, paying)
      return
    }
    if (!paying.flow || paying.pending) {
      finishCost(state, state.flow!, false)
      return
    }
  }
  finishCost(paying, flow, true)
  Object.assign(state, paying)
}

export function advance(state: BattleState) {
  let iterations = 0
  while (!state.pending && !state.winner && !state.error) {
    if (++iterations > 2000) {
      state.error = '効果の処理が繰り返されています。一手戻って効果設定を確認してください。'
      break
    }
    if (state.flow) {
      const flow = state.flow
      if (flow.costs && flow.steps[0]?.kind !== 'pick') {
        payCosts(state)
        continue
      }
      const step = flow.steps.shift()
      if (step) executeStep(state, flow, step)
      else state.flow = undefined
    } else if (state.jobs.length) runBatch(state, state.jobs.shift()!)
    else if (state.tasks.length) runTask(state, state.tasks.shift()!)
    else break
  }
}

function answer(state: BattleState, values: string[]) {
  const pending = state.pending!
  const resume = pending.resume
  const id = values[0]
  state.pending = undefined
  switch (resume.kind) {
    case 'mulligan': {
      const player = state.players[state.setupSide]
      if (id === 'yes') {
        for (const card of [...player.zones.hand]) movePiece(state, card, 'deck', 'bottom', false, [], false)
        shuffle(state, player.zones.deck)
        openingHand(state, state.setupSide)
      }
      state.log.push(player.name + 'が初手' + player.zones.hand.length + '枚を' + (id === 'yes' ? '引き直した' : '確定した'))
      if (state.setupSide === state.first) {
        state.setupSide = other(state.first)
        askMulligan(state)
      } else state.tasks.push({ kind: 'turn' })
      break
    }
    case 'replaceLoss':
      finishCombat(state, id)
      break
    case 'comparePower': {
      const weaker = values.reduce((a, b) => powerOf(state, state.pieces[a]) < powerOf(state, state.pieces[b]) ? a : b)
      const events: Occurrence[] = []
      movePiece(state, weaker, 'log', 'bottom', false, events, true, pending.side)
      emit(state, ...events)
      break
    }
    case 'cost':
      state.tasks.push({ kind: 'use', id: resume.source, costs: values })
      break
    case 'attack':
      declare(state, state.pieces[resume.source], state.pieces[id])
      break
    case 'block':
      continueDeclaration(state, id)
      break
    case 'call':
      resolveCall(state, resume.actor, id)
      break
    case 'specialCall':
      resolveCall(state, resume.actor, id, true)
      break
    case 'job': {
      const index = Number(id)
      const job = resume.jobs[index]
      state.jobs.unshift(resume.jobs.filter((_, entry) => entry !== index))
      beginJob(state, job)
      break
    }
    case 'accept':
      if (id === 'yes') acceptJob(state, resume.job)
      else state.log.push(jobLabel(state, resume.job) + 'を見送った')
      break
    case 'pick':
      finishPick(state, state.flow!, resume.step, values)
      break
    case 'declareColor': {
      const color = colors.find(value => value === id)
      state.flow!.declaredColor = color
      state.log.push(state.players[pending.side].name + 'が ' + color + ' を宣言')
      break
    }
    case 'order':
      queueMove(state, state.flow!, resume.step, values.map((value) => resume.targets.find((target) => target.id === value)!), true)
      break
    case 'move': {
      const targets = resume.each ? resume.targets.slice(0, 1) : resume.targets
      moveTargets(state, state.flow!, resume.step, targets, id === 'top' ? 'top' : 'bottom')
      if (resume.each && resume.targets.length > 1 && state.flow && !state.winner) {
        queueMove(state, state.flow, resume.step, resume.targets.slice(1), true)
      }
      break
    }
    case 'acknowledge':
      break
  }
}

function performAction(state: BattleState, action: CardAction) {
  const source = state.pieces[action.source]
  const heading = action.kind === 'set' ? action.label : labelOf(state, source) + ' · ' + action.label
  beginLogSection(state, 'action', heading)
  switch (action.kind) {
    case 'use': return useCard(state, source)
    case 'attack': {
      const targets = state.players[other(source.owner)].zones.field.filter((id) => state.pieces[id].rested)
      return choose(state, source.owner, '攻撃する相手のヨコのライバーを選んでください',
        targets.map((id) => pieceOption(state, id, source.owner)), 1, 1, { kind: 'attack', source: source.id })
    }
    case 'call': return declare(state, source)
    case 'activate': return beginJob(state, mainJob(state, source, action.effect!)!)
    case 'set': {
      const events: Occurrence[] = []
      movePiece(state, source.id, 'set', 'bottom', false, events)
      state.setUsed = true
      return emit(state, ...events)
    }
  }
}

export function validAnswer(state: BattleState, values: string[]): boolean {
  const pending = state.pending
  if (!pending || values.length < pending.min || values.length > pending.max || new Set(values).size !== values.length
      || values.some((key) => !pending.options.some((candidate) => candidate.key === key))) return false
  if (pending.resume.kind === 'comparePower') return powerOf(state, state.pieces[values[0]]) !== powerOf(state, state.pieces[values[1]])
  if (pending.resume.kind === 'cost') {
    const source = state.pieces[pending.resume.source]
    if (values.reduce((sum, id) => sum + 1 + extraCost(state, source, id), 0) < pending.max) return false
    return !pending.resume.fieldMustLeave || values.some(id => state.pieces[id].zone === 'field')
  }
  return true
}

const phaseAfter: Partial<Record<Phase, 'action' | 'set' | 'end'>> = { main: 'action', action: 'set', set: 'end' }

export function nextManualPhase(state: BattleState): PlayPhase | undefined {
  if (state.phase === 'main' && state.turn === state.first && state.number === 1) return 'set'
  return phaseAfter[state.phase]
}

export function dispatch(session: Session, command: Command): Session {
  const before = session.state
  if (command.kind === 'redo') {
    if (!session.future?.length) return session
    return { state: session.future.at(-1)!, history: [...session.history, before], future: session.future.slice(0, -1) }
  }
  if (command.kind === 'undo') {
    if (!session.history.length) return session
    return { state: session.history.at(-1)!, history: session.history.slice(0, -1), future: [...(session.future ?? []), before] }
  }
  if (before.winner || before.error) return session
  if (command.kind === 'answer' && !validAnswer(before, command.values)) return session
  if (command.kind === 'action' && !cardActions(before, command.action.source).some((candidate) =>
    candidate.kind === command.action.kind && candidate.effect === command.action.effect)) return session
  if (command.kind === 'endPhase' && (before.pending || !nextManualPhase(before) || before.practice)) return session
  const { cards, ...match } = before
  const state: BattleState = { ...structuredClone(match), cards }
  switch (command.kind) {
    case 'answer': answer(state, command.values); break
    case 'action': performAction(state, command.action); break
    case 'endPhase': {
      const phase = nextManualPhase(state)!
      if (state.phase === 'main' && phase === 'set') state.log.push('先攻の初ターンはアクションフェイズを省略')
      state.tasks.push({ kind: 'phase', phase })
      break
    }
  }
  advance(state)
  return { state, history: [...session.history, before] }
}


