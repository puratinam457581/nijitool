import { useMemo } from 'react'
import type { Card } from '../types'
import { defaultDefinition, timings, type BattleDefinition } from '../../../../src/lib/battle/definition'
import { pendingEffect, suggestions } from '../lib/battleSuggestions'

export function EffectSuggestions({ card, catalog, onChange }: {
  card: Card
  catalog: Card[]
  onChange: (battle: BattleDefinition) => void
}) {
  const choices = useMemo(() => suggestions(card, catalog), [card, catalog])
  if (card.type === 'color') return null
  function apply(definition: BattleDefinition) {
    if (card.battle?.effects.length && !window.confirm('編集中の効果を候補で置き換えますか？')) return
    onChange(structuredClone(definition))
  }
  return <section className="my-3 space-y-2 rounded border border-gray-200 p-3 text-sm">
    <h3 className="font-bold">他のカードから効果を再利用</h3>
    {choices.map(({ source, definition, reason, fragment }) => <details key={source.id} open={choices.length === 1}>
      <summary className="cursor-pointer">{reason} · {source.id} {source.name}</summary>
      <p className="my-2 whitespace-pre-wrap">{source.text}</p>
      <p>{definition.effects.map(effect => timings[effect.timing] + '／' + effect.label).join('、')}</p>
      <button type="button" className="mt-1 text-indigo-700 underline" onClick={() => apply(definition)}>この効果を下書きにする</button>
      {fragment && !!card.battle?.effects.length && <button type="button" className="ml-3 text-indigo-700 underline" onClick={() => {
        const effects = definition.effects.map(effect => ({ ...structuredClone(effect), id: crypto.randomUUID() }))
        onChange({ ...card.battle!, status: 'missing', effects: [...card.battle!.effects, ...effects] })
      }}>編集中の効果に追加する</button>}
    </details>)}
    {pendingEffect(card) && <p>保存すると対戦効果の確認待ちに入ります。条件・枚数・コストを確認後、下の登録状態を変更してください。</p>}
    <button type="button" className="text-indigo-700 underline" onClick={() => onChange({
      ...(card.battle ?? defaultDefinition), status: card.battle?.status === 'ruling' ? 'ruling' : 'missing',
      note: card.battle?.note || 'AIに登録を依頼',
    })}>対戦効果の確認待ちにする（保存時に追加）</button>
  </section>
}
