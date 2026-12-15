import { expect, it } from 'vitest'
import { dummyCard, dummyMatch } from '../fixtures/battle'
import { suggestions, pendingEffect, revision } from '../../tools/card-input/src/lib/battleSuggestions'
import { mergeDecks } from '../../src/lib/deckSync'
import { beginBattle, dispatch, advance, cardActions } from '../../src/lib/battle/engine'
import { addPiece, makeState, powerOf } from '../../src/lib/battle/state'
import { emit } from '../../src/lib/battle/rules'

it('見る枚数だけを変更し、元カードと選択枚数を保持する', () => {
  const source = dummyCard(1)
  source.text = '上から3枚を見て、1枚を選ぶ'
  source.battle = { version: 1, status: 'ready', effects: [{
    id: 'test', label: '確認', timing: 'enter', steps: [
      { kind: 'look', side: 'own', viewer: 'own', count: 3, key: '見た' },
      { kind: 'pick', chooser: 'own', key: '選ぶ', count: 1, query: { from: '見た', side: 'own', zones: ['deck'] } },
    ],
  }] }
  const target = { ...dummyCard(2), text: '上から５枚を見て、1枚を選ぶ' }
  const [candidate] = suggestions(target, [source, target])
  expect(candidate.definition.effects[0].steps).toMatchObject([{ count: 5 }, { count: 1 }])
  expect(source.battle.effects[0].steps[0]).toMatchObject({ count: 3 })
  expect(pendingEffect({ ...target, battle: candidate.definition })).toBe(true)
  expect(revision(target)).not.toBe(revision({ ...target, text: '変更' }))
})

it('同時編集を別のデッキとして残し、変更と削除が重なった場合も編集内容を残す', () => {
  const [deck] = dummyMatch().decks
  const local = { ...deck, name: 'PC' }
  const remote = { ...deck, name: 'スマホ' }
  const result = mergeDecks([deck], [local], [remote])
  expect(result.conflicts).toBe(1)
  expect(result.merged.map(item => item.name)).toEqual(['スマホ', 'PC（端末の変更）'])
  expect(mergeDecks([deck], [local], result.merged).merged).toHaveLength(2)
  expect(mergeDecks([deck], [], [remote]).merged).toEqual([remote])
  expect(mergeDecks([deck], [deck], []).merged).toEqual([])
})

it('巻き戻し後のやり直しは同じ手札を復元し、別の操作で履歴を分岐する', () => {
  const { cards, decks } = dummyMatch()
  const first = beginBattle(decks, cards, 0, 26)
  const redraw = dispatch(first, { kind: 'answer', values: ['yes'] })
  const undo = dispatch(redraw, { kind: 'undo' })
  expect(dispatch(undo, { kind: 'redo' }).state).toEqual(redraw.state)
  const branch = dispatch(undo, { kind: 'answer', values: ['no'] })
  expect(dispatch(branch, { kind: 'redo' })).toBe(branch)
})

it('常時パワーは味方の条件に追従し、行動制限中はコールを宣言できない', () => {
  const card = dummyCard(1)
  card.battle = { version: 1, status: 'ready', effects: [], passive: { minLevel: 3, tag: '練習', amount: 1000 } }
  const ally = { ...dummyCard(2), level: 3 }
  const state = makeState([card, ally], ['A', 'B'], 0, 18)
  state.phase = 'action'
  const piece = addPiece(state, 0, 'field', { cardId: card.id })
  addPiece(state, 1, 'line', { color: 'R' })
  expect(powerOf(state, piece)).toBe(card.power)
  addPiece(state, 0, 'field', { cardId: ally.id })
  expect(powerOf(state, piece)).toBe(card.power! + 1000)
  expect(cardActions(state, piece.id)).toHaveLength(1)
  piece.callDisabled = true
  expect(cardActions(state, piece.id)).toEqual([])
})

it('ステージとその下のカードを指定順に戻し、チャンネルの下は維持する', () => {
  const stage = dummyCard(1, 'stage')
  stage.battle = { version: 1, status: 'ready', effects: [{
    id: 'stack', timing: 'enter', label: '戻す', steps: [{ kind: 'returnStack', stage: true }],
  }] }
  const plain = dummyCard(2)
  const state = makeState([stage, plain], ['A', 'B'], 0, 100)
  const source = addPiece(state, 0, 'stage', { cardId: stage.id })
  const attached = addPiece(state, 0, 'stageUnder', { cardId: plain.id })
  const under = addPiece(state, 0, 'under', { cardId: plain.id })
  emit(state, { timing: 'enter', side: 0, piece: source.id })
  advance(state)
  const result = dispatch({ state, history: [] }, { kind: 'answer', values: [source.id, attached.id] })
  expect(result.state.players[0].zones).toMatchObject({ deck: [source.id, attached.id], stageUnder: [], under: [under.id], log: [] })
})
