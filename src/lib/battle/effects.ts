import { colors, type Step } from './definition'
import {
  choose, labelOf, option, other, pieceOption, powerOf, shuffle, snapshot, stillThere,
  type BattleState, type Flow, type Occurrence, type Side, type Target,
} from './state'
import {
  canMove, conditionMet, draw, emit, jobLabel, movePiece, query, refs, relative, reveal, turnPiece, useKey,
} from './rules'

type Move = Extract<Step, { kind: 'move' }>
type Pick = Extract<Step, { kind: 'pick' }>

export function finishCost(state: BattleState, flow: Flow, success: boolean): void {
  if (!success) {
    state.log.push(jobLabel(state, flow.job) + ' — 追加コストを支払えないため処理を見送り')
    state.flow = undefined
    return
  }
  flow.costs = false
  flow.steps = [...flow.job.effect.steps]
  if (flow.job.effect.once) state.used.push(useKey(flow.job))
  state.log.push(jobLabel(state, flow.job) + ' — 追加コスト支払い完了')
}

export function finishPick(state: BattleState, flow: Flow, step: Pick, values: string[]): void {
  flow.selections[step.key] = values.map((id) => snapshot(state, id))
  const labels = values.map((id) => {
    const piece = state.pieces[id]
    return piece.faceUp && piece.zone !== 'deck' && piece.zone !== 'hand' ? labelOf(state, piece) : undefined
  })
  const result = !values.length ? '見送り' : labels.every(Boolean) ? labels.join('、') : values.length + '枚'
  state.log.push(state.players[relative(flow.job.side, step.chooser)].name + 'が「' + step.key + '」で' + result + 'を選択')
  if (flow.costs && values.length !== step.count) finishCost(state, flow, false)
}

export function moveTargets(state: BattleState, flow: Flow, step: Move, targets: Target[], position: 'top' | 'bottom'): void {
  const events: Occurrence[] = []
  const available = targets.filter((target) => stillThere(state, target) && canMove(state, state.pieces[target.id], step.to, flow.job.side))
  if (flow.costs && (!targets.length || available.length !== targets.length)) {
    finishCost(state, flow, false)
    return
  }
  let moved = 0
  // ステージと下のカードをまとめて戻す場合、先にステージを動かしても下のカードをログに送らない。
  const stack = state.players[flow.job.side].zones.stageUnder
  if (step.to === 'deck' && available.some(t => t.zone === 'stage') && stack.every(id => available.some(t => t.id === id))) {
    state.players[flow.job.side].zones.stageUnder = []
  }
  const ordered = position === 'top' ? [...available].reverse() : available
  for (const target of ordered) {
    if (movePiece(state, target.id, step.to, position, step.facing === 'rested', events, true, flow.job.side)) moved++
    if (state.winner) return
  }
  if (step.result) flow.results[step.result] = (flow.results[step.result] ?? 0) + moved
  if (moved < targets.length) state.log.push('移動できない対象への処理を省略')
  if (moved && step.to === 'deck') state.log.push(moved + '枚を山札の' + (position === 'top' ? '上' : '下') + 'へ')
  emit(state, ...events)
}

export function queueMove(state: BattleState, flow: Flow, step: Move, targets: Target[], ordered = false): void {
  if (!flow.costs) {
    const available = targets.filter((target) => stillThere(state, target))
    if (targets.length && !available.length) state.log.push('選んだカードが元の領域にないため、移動を省略')
    targets = available
  }
  const side = relative(flow.job.side, step.chooser ?? 'own')
  if (step.ordered && !ordered && targets.length > 1) {
    choose(state, side, '上から順にカードを並べてください', targets.map(({ id }) => pieceOption(state, id, side)),
      targets.length, targets.length, { kind: 'order', step, targets }, true)
  } else if (step.to === 'deck' && (step.position === 'ask' || step.position === 'separate') && targets.length) {
    const each = step.position === 'separate'
    const title = each ? pieceOption(state, targets[0].id, side).label + 'を置く位置を選んでください' : 'まとめて置く位置を選んでください'
    choose(state, side, title, [option('top', '山札の上'), option('bottom', '山札の下')], 1, 1, { kind: 'move', step, targets, each })
  } else {
    moveTargets(state, flow, step, targets, step.position === 'top' ? 'top' : 'bottom')
  }
}

export function colorOptions(state: BattleState, side: Side, viewer: Side, downOnly = false) {
  return state.players[side].line.flatMap((id) => id && (!downOnly || !state.pieces[id].faceUp) ? [pieceOption(state, id, viewer)] : [])
}

export function resolveCall(state: BattleState, actor: Target, colorId: string, special = false): void {
  const source = state.pieces[actor.id]
  if (!special && !stillThere(state, actor)) return
  const target = state.pieces[colorId]
  const events: Occurrence[] = []
  state.log.push(state.players[source.owner].name + 'がカラーラインの' + (state.players[target.owner].line.indexOf(colorId) + 1) + '番を選択')
  reveal(state, colorId, events)
  const card = state.cards[source.cardId!]
  const match = (card?.colors.includes(target.color!) || source.extraColors.includes(target.color!))
  state.log.push((special ? 'SPコール' : 'カラーコール') + (match ? '成功' : '失敗'))
  if (match && movePiece(state, colorId, 'rainbow', 'bottom', false, events)) {
    events.push({ timing: 'callSuccess', piece: actor.id, side: source.owner, target: colorId })
  }
  emit(state, ...events)
}

export function executeStep(state: BattleState, flow: Flow, step: Step): void {
  const side = flow.job.side
  const targets = 'from' in step ? refs(state, flow, step.from) : []
  const current = targets.filter((target) => stillThere(state, target)).map((target) => state.pieces[target.id])
  const events: Occurrence[] = []

  switch (step.kind) {
    case 'declareColor':
      choose(state, side, '色を1つ宣言してください', colors.map(color => option(color, color)), 1, 1, { kind: 'declareColor' })
      return
    case 'selectAll':
      flow.selections[step.key] = query(state, flow, step.query).map(id => snapshot(state, id))
      return
    case 'draw':
      draw(state, relative(side, step.side), step.until ? Math.max(0, step.count - state.players[relative(side, step.side)].zones.hand.length) : step.count)
      return
    case 'look': {
      const ids = state.players[relative(side, step.side)].zones.deck.slice(0, step.count)
      flow.selections[step.key] = ids.map((id) => snapshot(state, id))
      flow.views.push({ ids, sides: step.viewer === 'both' ? [0, 1] : [relative(side, step.viewer)] })
      state.log.push('山札の上から' + ids.length + '枚を確認')
      if (!ids.length) return
      const viewer = step.viewer === 'both' ? side : relative(side, step.viewer)
      choose(state, viewer, '山札の上から' + ids.length + '枚を確認してください', [option('ok', '確認した')], 1, 1, { kind: 'acknowledge' })
      return
    }
    case 'show': {
      const ids = current.map((piece) => piece.id)
      if (!ids.length) return
      const viewers: Side[] = step.viewer === 'both' ? [0, 1] : [relative(side, step.viewer)]
      // 裏のカラーカードを「見る」手順では色を渡さない。色の公開は「表にする」手順を通る。
      const pieces = current.filter((piece) => !piece.color || piece.faceUp)
      if (!pieces.length) return
      flow.views.push({ ids: pieces.map((piece) => piece.id), sides: viewers })
      state.log.push(step.viewer === 'both' ? pieces.map((piece) => labelOf(state, piece)).join('、') + 'を公開' : pieces.length + '枚を指定側だけに表示')
      choose(state, viewers.length === 2 ? side : viewers[0], (step.viewer === 'both' ? '公開した' : '見ることができる') + 'カードを確認してください',
        [option('ok', '確認した')], 1, 1, { kind: 'acknowledge' })
      return
    }
    case 'pick': {
      const chooser = relative(side, step.chooser)
      const candidates = query(state, flow, step.query)
      if (!candidates.length || ((flow.costs || step.exact) && candidates.length < step.count)) {
        flow.selections[step.key] = []
        state.log.push('「' + step.key + '」の対象が' + (candidates.length ? '不足' : '0枚') + 'のため省略')
        if (flow.costs) finishCost(state, flow, false)
        return
      }
      const max = Math.min(candidates.length, step.count)
      choose(state, chooser, step.key, candidates.map((id) => pieceOption(state, id, chooser)), step.optional ? 0 : max, max, { kind: 'pick', step })
      return
    }
    case 'move':
      queueMove(state, flow, step, targets)
      return
    case 'face':
      for (const piece of current) reveal(state, piece.id, events)
      break
    case 'turn': {
      if (flow.costs && (!current.length || current.some((piece) => (piece.zone !== 'field' && piece.zone !== 'stage') || piece.rested === (step.facing === 'rested')))) {
        finishCost(state, flow, false)
        return
      }
      const changed = current.filter((piece) => turnPiece(state, piece.id, step.facing === 'rested', events))
      if (step.result) flow.results[step.result] = changed.length
      break
    }
    case 'power': {
      const addition = step.addPowerFrom ? refs(state, flow, step.addPowerFrom).reduce((sum, target) => sum + target.power, 0) : 0
      for (const piece of current) {
        piece.power += step.amount + addition
        state.log.push(labelOf(state, piece) + 'のパワーをターン中 ' + (step.amount + addition) + ' 変更')
      }
      return
    }
    case 'protectFromEffectLog':
      for (const piece of current) {
        piece.protectFromEffectLog = true
        state.log.push(labelOf(state, piece) + 'はこのターン中、相手の効果でログに置かれない')
      }
      return
    case 'colors':
      for (const piece of current) {
        piece.extraColors = [...new Set([...piece.extraColors, ...step.colors])]
        state.log.push(labelOf(state, piece) + 'がターン中 ' + step.colors.join('・') + ' を得る')
      }
      return
    case 'comparePower': {
      const ids = state.players.flatMap(player => player.zones.field)
      if (new Set(ids.map(id => powerOf(state, state.pieces[id]))).size > 1) {
        choose(state, side, 'パワーの異なるライバーを2枚選んでください', ids.map(id => pieceOption(state, id, side)), 2, 2, { kind: 'comparePower' })
      }
      return
    }
    case 'combatPower':
      if (state.combat) {
        const bonuses = state.combat.bonuses ??= {}
        for (const piece of current) bonuses[piece.id] = (bonuses[piece.id] ?? 0) + step.amount
      }
      return
    case 'mill': {
      const id = state.players[side].zones.deck[0]
      flow.selections[step.key] = []
      if (id && movePiece(state, id, 'log', 'bottom', false, events, true, side)) flow.selections[step.key].push(snapshot(state, id))
      break
    }
    case 'returnStack': {
      const zones = state.players[side].zones
      const ids = step.stage ? [...zones.stageUnder, ...zones.stage] : zones.under
      queueMove(state, flow, { kind: 'move', from: '@self', to: 'deck', ordered: true, position: 'bottom' },
        ids.map(id => snapshot(state, id)))
      return
    }
    case 'playEvent': {
      for (const piece of current) {
        const card = state.cards[piece.cardId!]
        if (piece.zone !== 'log' || card?.type !== 'event') continue
        const effects = card.battle?.effects.filter(effect => effect.timing === 'event') ?? []
        const jobs = effects.map((effect, index) => ({
          source: piece.id, visit: piece.visit, side: piece.owner,
          event: { timing: 'event' as const, side: piece.owner, piece: piece.id },
          effect: step.bottom && index === effects.length - 1
            ? { ...effect, steps: [...effect.steps, { kind: 'move' as const, from: '@self', to: 'deck' as const, position: 'bottom' as const }] }
            : effect,
        }))
        for (const job of jobs) state.jobs.push([job])
      }
      return
    }
    case 'shuffle':
      shuffle(state, state.players[side].zones.deck)
      flow.views = []
      state.log.push(state.players[side].name + 'が山札をシャッフル')
      return
    case 'clearField':
      for (const player of state.players) {
        for (const id of [...player.zones.field]) movePiece(state, id, 'log', 'bottom', false, events, true, side)
      }
      break
    case 'restrict':
      for (const piece of current) {
        piece.callDisabled = true
        if (step.attack) piece.attackDisabled = true
      }
      return
    case 'blockDisabled':
      for (const piece of current) piece.blockDisabled = true
      return
    case 'skipReady':
      for (const piece of current) piece.skipReady = state.players[piece.owner].turns + 1
      return
    case 'cancelBattle':
      if (state.combat) {
        state.combat.cancelled = true
        state.log.push('効果でバトルを中止')
      }
      return
    case 'specialCall': {
      const actor = current.find((piece) => piece.zone === 'field' && state.cards[piece.cardId!]?.type === 'liver')
      if (!actor) return
      const options = colorOptions(state, other(actor.owner), side, step.faceDownOnly)
      if (options.length) choose(state, side, 'SPコールする相手のカラーを選んでください', options, 1, 1, {
        kind: 'specialCall', actor: snapshot(state, actor.id),
      })
      return
    }
    case 'if':
      if (conditionMet(state, flow, step.condition) !== !!step.negate) flow.steps.unshift(...step.steps)
      else state.log.push('条件を満たさないため手順を省略')
      return
  }
  emit(state, ...events)
}

