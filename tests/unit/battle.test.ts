import { describe, expect, it } from 'vitest'
import { advance, beginBattle, cardActions, dispatch, startPractice, type ActionKind } from '../../src/lib/battle/engine'
import type { Effect } from '../../src/lib/battle/definition'
import { canMove, draw, emit, movePiece } from '../../src/lib/battle/rules'
import { addPiece, deckProblems, makeState, powerOf, type BattleState, type Session, type Side } from '../../src/lib/battle/state'
import { dummyCard, dummyMatch } from '../fixtures/battle'

const tick = (state: BattleState) => { advance(state); return { state, history: [] } as Session }
const answer = (session: Session, ...values: string[]) => dispatch(session, { kind: 'answer', values })
const act = (session: Session, source: string, kind: ActionKind) => {
  const action = cardActions(session.state, source).find((entry) => entry.kind === kind)
  expect(action).toBeDefined()
  return dispatch(session, { kind: 'action', action: action! })
}
const end = (session: Session) => dispatch(session, { kind: 'endPhase' })
const fixture = (effects: Effect[] = []) => {
  const source = dummyCard(1)
  source.battle = { version: 1, status: 'ready', effects }
  const plain = dummyCard(2)
  const state = makeState([source, plain], ['練習A', '練習B'], 0, 12)
  state.phase = 'main'
  state.number = 1
  for (const side of [0, 1] as Side[]) {
    for (let index = 0; index < 8; index++) addPiece(state, side, 'deck', { cardId: plain.id })
    addPiece(state, side, 'line', { color: side === 0 ? 'R' : 'V' })
    state.players[side].line[0] = state.players[side].zones.line[0]
  }
  return { state, source, plain }
}

function drawEffect(label: string, timing: Effect['timing'], extra: Partial<Effect> = {}): Effect {
  return { id: label, label, timing, steps: [{ kind: 'draw', side: 'own', count: 1 }], ...extra }
}

describe('一人回し', () => {
  it('追加コストとして移動したカードのタグとLvを参照できる', () => {
    const { state, source, plain } = fixture([{
      id: 'tag-reference', label: '追加コストとの比較', timing: 'main',
      costs: [
        { kind: 'pick', key: '支払うカード', chooser: 'own', query: { side: 'own', zones: ['field'], type: 'liver', otherThanSource: true }, count: 1 },
        { kind: 'move', from: '支払うカード', to: 'deck', position: 'bottom' },
      ],
      steps: [
        { kind: 'selectAll', key: '登場するカード', query: { side: 'own', zones: ['log'], sharedTagFrom: '支払うカード', levelFrom: '支払うカード', levelOffset: 1 } },
        { kind: 'move', from: '登場するカード', to: 'field' },
      ],
    }])
    source.tags = ['発動元']
    plain.tags = ['支払い側']
    plain.level = 1
    plain.battle = { version: 1, status: 'ready', deckLevel: 0, effects: [] }
    const matching = { ...dummyCard(10), level: 2, tags: ['支払い側'] }
    const mismatching = { ...dummyCard(11), level: 2, tags: ['発動元'] }
    state.cards[matching.id] = matching
    state.cards[mismatching.id] = mismatching
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    const cost = addPiece(state, 0, 'field', { cardId: plain.id })
    const a = addPiece(state, 0, 'log', { cardId: matching.id })
    const b = addPiece(state, 0, 'log', { cardId: mismatching.id })
    const result = answer(act(tick(state), actor.id, 'activate'), cost.id).state
    expect(result.pieces[cost.id].zone).toBe('deck')
    expect(result.pieces[a.id].zone).toBe('field')
    expect(result.pieces[b.id].zone).toBe('log')
  })

  it('相手の色を表にして、宣言した色と一致した場合のみ処理を続ける', () => {
    const { state, source } = fixture([{
      id: 'declare', label: '色の確認', timing: 'enter',
      steps: [
        { kind: 'declareColor' },
        { kind: 'selectAll', key: '裏の色', query: { side: 'other', zones: ['line'], face: 'down' } },
        { kind: 'face', from: '裏の色' },
        { kind: 'if', condition: { kind: 'declaredColor', from: '裏の色' },
          steps: [{ kind: 'power', from: '@self', amount: 500 }] },
      ],
    }])
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    emit(state, { timing: 'enter', piece: actor.id, side: 0 })
    const game = tick(state)
    expect(game.state.pending?.resume.kind).toBe('declareColor')
    expect(answer(game, 'R').state.pieces[actor.id].power).toBe(0)
    expect(answer(game, 'V').state.pieces[actor.id].power).toBe(500)
  })

  it('相手効果からのログ移動だけを防ぎ、ターン交代で解除する', () => {
    const { state, source, plain } = fixture([{
      id: 'protect', label: '保護の確認', timing: 'main',
      steps: [{ kind: 'protectFromEffectLog', from: '@self' }],
    }])
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    const normal = addPiece(state, 0, 'field', { cardId: plain.id })
    const game = act(tick(state), actor.id, 'activate')
    const protectedPiece = game.state.pieces[actor.id]
    expect(movePiece(game.state, actor.id, 'log', 'bottom', false, [], true, 1)).toBe(false)
    expect(movePiece(game.state, normal.id, 'log', 'bottom', false, [], true, 1)).toBe(true)
    expect(canMove(game.state, protectedPiece, 'hand', 1)).toBe(true)
    expect(canMove(game.state, protectedPiece, 'log', 0)).toBe(true)
    expect(canMove(game.state, protectedPiece, 'log')).toBe(true)
    game.state.tasks.push({ kind: 'passTurn' })
    advance(game.state)
    expect(canMove(game.state, protectedPiece, 'log', 1)).toBe(true)
  })

  it('Lv9のライバーをデッキに登録でき、3兆の加算を次のターンに持ち越さない', () => {
    const match = dummyMatch()
    const highLevelCard = match.cards.find(card => card.id === match.decks[0].cards[0].cardId)!
    highLevelCard.level = 9
    expect(deckProblems(match.decks[0], match.cards)).toEqual([])

    const amount = 3_000_000_000_000
    const { state, source } = fixture([{
      id: 'large-power',
      label: 'パワー加算の確認',
      timing: 'main',
      steps: [{ kind: 'power', from: '@self', amount }],
    }])
    source.level = 9
    source.power = 0
    const piece = addPiece(state, 0, 'field', { cardId: source.id })
    let game = act(tick(state), piece.id, 'activate')
    expect(powerOf(game.state, game.state.pieces[piece.id])).toBe(amount)

    for (let phase = 0; phase < 4 && game.state.turn === 0; phase++) game = end(game)
    expect(game.state.turn).toBe(1)
    expect(powerOf(game.state, game.state.pieces[piece.id])).toBe(0)
  })

  it('両側の引き直しと先攻・後攻のフェイズを進め、引き直しを再現する', () => {
    const { cards, decks } = dummyMatch()
    const match = beginBattle(decks, cards, 1, 48)
    expect(match.state.players.map((player) => player.zones.hand.length)).toEqual([7, 5])
    expect(match.state.pending?.side).toBe(1)
    const redraw = answer(match, 'yes')
    const undone = dispatch(redraw, { kind: 'undo' })
    expect(undone.state).toEqual(match.state)
    expect(answer(undone, 'yes').state).toEqual(redraw.state)
    expect(redraw.state.pending?.side).toBe(0)
    let game = answer(redraw, 'no')
    expect(game.state.phase).toBe('main')
    game = end(game)
    expect(game.state.phase).toBe('set')
    game = end(game)
    expect(game.state.turn).toBe(0)
    expect(game.state.phase).toBe('main')
    game = end(game)
    expect(game.state.phase).toBe('action')
  })

  it('構築違反・状態未登録・裁定未確定のデッキを開始できない', () => {
    const { cards, decks } = dummyMatch()
    const short = { ...decks[0], cards: decks[0].cards.slice(1) }
    expect(deckProblems(short, cards)).toContain('あと4枚足りません')
    expect(() => beginBattle([short, decks[1]], cards, 0, 1)).toThrow('あと4枚足りません')
    cards[0].battle = { version: 1, status: 'ruling', effects: [] }
    cards[1].battle = undefined
    expect(() => beginBattle(decks, cards, 0, 1)).toThrow(/裁定未確定[\s\S]*未実装/)
    expect(deckProblems({ ...decks[0], channelId: cards[2].id }, cards)).toContain('チャンネル枠に有効なチャンネルカードがありません')
    const color = { ...dummyCard(100), type: 'color' as const, colors: ['R' as const], classes: [] }
    const adulterated = { ...decks[0], cards: [...decks[0].cards.slice(1), { cardId: color.id, printingId: color.id, count: 4 }] }
    expect(deckProblems(adulterated, [...cards, color])).toContain('カラーカードはメインデッキに入れられません')
  })

  it('フィールドが5枚なら登場コストに場のカードを含め、手札も一緒に払える', () => {
    const { state, source, plain } = fixture()
    source.level = 2
    const toPlay = addPiece(state, 0, 'hand', { cardId: source.id })
    const hand1 = addPiece(state, 0, 'hand', { cardId: plain.id })
    const hand2 = addPiece(state, 0, 'hand', { cardId: plain.id })
    const field = Array.from({ length: 5 }, () => addPiece(state, 0, 'field', { cardId: plain.id }))
    const payment = act(tick(state), toPlay.id, 'use')
    expect(payment.state.pending?.options.map((option) => option.key)).not.toContain(toPlay.id)
    expect(answer(payment, hand1.id, hand2.id)).toBe(payment)
    const resolved = answer(payment, hand1.id, field[0].id)
    expect(resolved.state.players[0].zones.field).toContain(toPlay.id)
    expect(resolved.state.players[0].zones.field).toHaveLength(5)
    expect(resolved.state.players[0].zones.log).toEqual([hand1.id, field[0].id])
    const costLine = resolved.state.log.findIndex((line) => line.startsWith('コスト —'))
    expect(resolved.state.logCards?.[costLine]).toEqual([hand1.id, field[0].id])
    expect(dispatch(resolved, { kind: 'undo' }).state.logCards).toEqual(payment.state.logCards)
  })

  it('フィールドが5枚で登場コストが1枚なら場のカードだけを候補にする', () => {
    const { state, source, plain } = fixture()
    source.level = 1
    const toPlay = addPiece(state, 0, 'hand', { cardId: source.id })
    const hand = addPiece(state, 0, 'hand', { cardId: plain.id })
    const field = Array.from({ length: 5 }, () => addPiece(state, 0, 'field', { cardId: plain.id }))
    const payment = act(tick(state), toPlay.id, 'use')
    expect(payment.state.pending?.options.map((option) => option.key)).toEqual(field.map((piece) => piece.id))
    expect(answer(payment, hand.id)).toBe(payment)
    expect(answer(payment, field[0].id).state.players[0].zones.field).toContain(toPlay.id)
  })

  it('宣言時のブロッカーは相手が選び、ヨコからタテに戻った場合は同じ宣言に割り込めない', () => {
    const reaction: Effect = {
      id: 'ready', label: '宣言を受けてタテにする', timing: 'called', subject: 'any',
      steps: [{ kind: 'turn', from: '@self', facing: 'ready' }],
    }
    const { state, source, plain } = fixture([reaction])
    source.battle!.blocker = true
    state.phase = 'action'
    const actor = addPiece(state, 0, 'field', { cardId: plain.id })
    const defender = addPiece(state, 1, 'field', { cardId: source.id })
    defender.rested = true
    const game = act(tick(state), actor.id, 'call')
    expect(game.state.pieces[defender.id].rested).toBe(false)
    expect(game.state.pending?.resume.kind).toBe('call')
    expect(game.state.pending?.side).toBe(0)
    const blockedState = structuredClone(state)
    blockedState.pieces[defender.id].rested = false
    const willBlock = act(tick(blockedState), actor.id, 'call')
    expect(willBlock.state.pending?.side).toBe(1)
    expect(willBlock.state.pending?.resume.kind).toBe('block')
    const didBlock = answer(willBlock, defender.id)
    expect(didBlock.state.players[1].zones.line).toHaveLength(1)
    expect(didBlock.state.pieces[state.players[1].zones.line[0]].faceUp).toBe(false)
  })

  it('同時発動は手番側から選び、処理中に発動した効果は既存の待ち行列の後に回す', () => {
    const ready: Effect = { id: 'ready', label: 'タテにする', timing: 'mainStart', steps: [{ kind: 'turn', from: '@self', facing: 'ready' }, { kind: 'draw', side: 'own', count: 1 }] }
    const { state, source } = fixture([ready, drawEffect('同時効果', 'mainStart'), drawEffect('後で発動', 'ready')])
    const a = addPiece(state, 0, 'field', { cardId: source.id })
    a.rested = true
    addPiece(state, 1, 'field', { cardId: source.id })
    emit(state, { timing: 'mainStart', side: 0 })
    const wait = tick(state)
    expect(wait.state.pending?.side).toBe(0)
    expect(wait.state.pending?.options).toHaveLength(2)
    const game = answer(wait, wait.state.pending!.options[0].key)
    expect(game.state.pending?.side).toBe(1)
    expect(game.state.log.some((message) => message.includes('後で発動'))).toBe(false)
    const over = answer(game, game.state.pending!.options[0].key)
    expect(over.state.players[0].zones.hand).toHaveLength(3)
    expect(over.state.players[1].zones.hand).toHaveLength(2)
    const activation = over.state.log.filter((message) => message.endsWith('を発動'))
    expect(activation.at(-1)).toContain('後で発動')
  })

  it('発動後に自ら場を離れても処理し、未宣言で場を離れた効果は処理しない', () => {
    const leave: Effect = {
      id: 'leave', label: '場を離れる', timing: 'enter', steps: [
        { kind: 'move', from: '@self', to: 'log' }, { kind: 'draw', side: 'own', count: 1 },
      ],
    }
    const { state, source } = fixture([leave, drawEffect('宣言前の効果', 'enter')])
    const piece = addPiece(state, 0, 'field', { cardId: source.id })
    emit(state, { timing: 'enter', side: 0, piece: piece.id })
    const wait = tick(state)
    const game = answer(wait, wait.state.pending!.options[0].key)
    expect(game.state.players[0].zones.hand).toHaveLength(1)
    expect(game.state.log.some((message) => message.includes('宣言前の効果') && message.includes('省略'))).toBe(true)
  })

  it('候補1枚でも選択を待ち、既に移動した対象への処理と後続条件を飛ばす', () => {
    const effect: Effect = {
      id: 'pick', label: '対象を選ぶ', timing: 'enter', steps: [
        { kind: 'pick', key: '対象を指定', chooser: 'own', query: { side: 'other', zones: ['field'] }, count: 1 },
        { kind: 'move', from: '対象を指定', to: 'hand' },
        { kind: 'move', from: '対象を指定', to: 'log', result: '移動成功' },
        { kind: 'if', condition: { kind: 'did', step: '移動成功', minimum: 1 }, steps: [{ kind: 'draw', side: 'own', count: 1 }] },
      ],
    }
    const { state, source, plain } = fixture([effect])
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    const target = addPiece(state, 1, 'field', { cardId: plain.id })
    emit(state, { timing: 'enter', side: 0, piece: actor.id })
    const waiting = tick(state)
    expect(waiting.state.pending?.options.map((option) => option.key)).toEqual([target.id])
    expect(end(waiting)).toBe(waiting)
    expect(answer(waiting, '不正な選択')).toBe(waiting)
    const done = answer(waiting, target.id)
    expect(done.state.players[1].zones.hand).toEqual([target.id])
    expect(done.state.players[0].zones.hand).toHaveLength(0)
    expect(dispatch(done, { kind: 'undo' }).state).toEqual(waiting.state)
  })

  it('ターン1回をカード個体で数え、見送りは消費せず、場へ戻った個体は再使用できる', () => {
    const { state, source } = fixture([drawEffect('一度だけ', 'main', { once: true, optional: true })])
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    const second = addPiece(state, 0, 'field', { cardId: source.id })
    let game = answer(act(tick(state), actor.id, 'activate'), 'no')
    expect(cardActions(game.state, actor.id)).toHaveLength(1)
    game = answer(act(game, actor.id, 'activate'), 'yes')
    expect(cardActions(game.state, actor.id)).toHaveLength(0)
    expect(cardActions(game.state, second.id)).toHaveLength(1)
    movePiece(game.state, actor.id, 'hand')
    movePiece(game.state, actor.id, 'field')
    expect(cardActions(game.state, actor.id)).toHaveLength(1)
  })

  it('SPコール成功とトリガーを別に発動し、表向きを選び直してもトリガーを発動しない', () => {
    const sp: Effect = { id: 'sp', label: 'SP実行', timing: 'main', steps: [{ kind: 'specialCall', from: '@self' }] }
    const { state, source } = fixture([sp, drawEffect('コール成功', 'callSuccess')])
    const channel = dummyCard(3, 'channel')
    channel.battle = { version: 1, status: 'ready', effects: [drawEffect('紫のトリガー', 'trigger', { triggerColor: 'V' })] }
    state.cards[channel.id] = channel
    addPiece(state, 1, 'channel', { cardId: channel.id })
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    const target = state.players[1].zones.line[0]
    const pending = act(tick(state), actor.id, 'activate')
    const result = answer(pending, target)
    expect(result.state.pieces[actor.id].rested).toBe(false)
    expect(result.state.players[0].zones.hand).toHaveLength(1)
    expect(result.state.players[1].zones.hand).toHaveLength(1)
    expect(result.state.log.findIndex((line) => line.includes('コール成功（'))).toBeLessThan(result.state.log.findIndex((line) => line.includes('紫のトリガー（')))
    const replay = dispatch(result, { kind: 'undo' })
    expect(replay.state.pieces[target].faceUp).toBe(false)
    expect(replay.state.pending?.options[0].label).toContain('裏向き')
    replay.state.pieces[target].faceUp = true
    expect(answer(replay, target).state.players[1].zones.hand).toHaveLength(0)
  })

  it('山札0枚の瞬間ににじエリアの枚数で勝敗を決め、残りの手順を止める', () => {
    const { state, plain } = fixture()
    state.players[0].zones.deck = state.players[0].zones.deck.slice(0, 2)
    addPiece(state, 1, 'rainbow', { color: 'R' })
    draw(state, 0, 3)
    expect(state.winner?.side).toBe(0)
    expect(state.players[0].zones.hand).toHaveLength(2)
    const { state: tie } = fixture()
    tie.players[0].zones.deck = [addPiece(tie, 0, 'deck', { cardId: plain.id }).id]
    draw(tie, 0, 2)
    expect(tie.winner?.side).toBe(1)
  })

  it.each([1, 2, 3, 4])('山札が%i枚なら上から最大3枚を公開し、公開した全カードのLvで判定する', (count) => {
    const effect: Effect = {
      id: 'same-level', label: 'Lvの一致を調べる', timing: 'main',
      steps: [
        { kind: 'look', key: '確認したカード', side: 'own', count: 3, viewer: 'both' },
        { kind: 'show', from: '確認したカード', viewer: 'both' },
        { kind: 'move', from: '確認したカード', to: 'deck', position: 'bottom', ordered: true },
        { kind: 'if', condition: { kind: 'sameLevel', from: '確認したカード', minimum: 1 },
          steps: [{ kind: 'power', from: '@self', amount: 3000 }] },
      ],
    }
    const { state, source } = fixture([effect])
    const actor = addPiece(state, 0, 'field', { cardId: source.id })
    const deck = state.players[0].zones.deck.slice(0, count)
    state.players[0].zones.deck = deck
    let game = act(tick(state), actor.id, 'activate')
    expect(game.state.pending?.prompt).toContain(Math.min(count, 3) + '枚を確認')
    game = answer(answer(game, 'ok'), 'ok')
    if (count > 1) game = answer(game, ...deck.slice(0, 3).reverse())
    expect(game.state.winner).toBeUndefined()
    expect(game.state.players[0].zones.deck).toEqual([...deck.slice(3), ...deck.slice(0, 3).reverse()])
    expect(game.state.pieces[actor.id].power).toBe(3000)
  })

  it('保存前の練習盤面で、画面から作った定義と同じ処理を使う', () => {
    const card = dummyCard(1)
    card.battle = { version: 1, status: 'ready', effects: [drawEffect('動作確認', 'enter')] }
    const test = startPractice(card, '動作確認')
    expect(test.state.practice).toBe(true)
    expect(test.state.players[0].zones.hand).toHaveLength(4)
  })
})

