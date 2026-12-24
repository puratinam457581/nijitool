import { useState, type ReactNode } from 'react'
import { BattleBoard } from '../../../../src/components/BattleBoard'
import {
  battleStatuses, colors, defaultDefinition, definitionErrors, stepLabels, timings, zones, type BattleDefinition,
  type Condition, type Effect, type Filter, type Selection, type Step, type Zone,
} from '../../../../src/lib/battle/definition'
import { dispatch, startPractice } from '../../../../src/lib/battle/engine'
import type { Session } from '../../../../src/lib/battle/state'
import type { Card, Color } from '../types'

const inputStyle = 'w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm'
const smallButton = 'rounded border border-gray-300 bg-white px-2 py-1 text-sm hover:border-indigo-600'
const ownOther = { own: '自分', other: '相手' } as const
const viewers = { ...ownOther, both: '両側' } as const
const directions = { ready: 'タテ', rested: 'ヨコ' } as const
const subjects = { self: 'このカード', own: '自分側', other: '相手側', any: 'どちらでも' } as const
const cardTypes = { liver: 'ライバー', event: 'イベント', stage: 'ステージ', channel: 'チャンネル', color: 'カラー' } as const
const emptyQuery = (): Selection => ({ side: 'own', zones: ['field'] })
const colorOptions = Object.fromEntries(colors.map((color) => [color, color])) as Record<Color, string>
const basicRefs = { '@self': 'このカード', '@event': 'きっかけになったカード', '@target': 'その行動の相手／対象' }
const initialConditions: Record<Condition['kind'], string> = {
  count: '条件に合うカードが指定枚数以上', sameLevel: '見たカードのLvが同じ',
  enteredThisTurn: 'このカードが登場したターン', did: '指定した手順が実際に処理された',
  declaredColor: '表にしたカラーカードが宣言した色と一致',
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1 text-xs font-semibold text-gray-700">{label}{children}</label>
}

function Dropdown<T extends string>({ label, items, value, onChange }: {
  label: string; items: Record<T, string>; value: T; onChange: (value: T) => void
}) {
  return <Field label={label}><select className={inputStyle} value={value} onChange={(event) => onChange(event.target.value as T)}>
    {Object.entries(items).map(([key, description]) => <option key={key} value={key}>{String(description)}</option>)}
  </select></Field>
}

function Input({ label, value, onChange }: { label: string; value?: string; onChange: (value: string) => void }) {
  return <Field label={label}><input value={value ?? ''} className={inputStyle} onChange={(event) => onChange(event.target.value)} /></Field>
}

function NumberInput({ label, value, onChange }: { label: string; value?: number; onChange: (value?: number) => void }) {
  return <Field label={label}><input type="number" step="1" className={inputStyle} value={value ?? ''}
    onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.valueAsNumber)} /></Field>
}

function Check({ label, checked, onChange }: { label: string; checked?: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>
}

function FilterFields({ filter, onChange }: { filter: Filter; onChange: (value: Filter) => void }) {
  return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
    <Dropdown label="種類" items={{ '': '指定なし', ...cardTypes }} value={filter.type ?? ''} onChange={(type) => onChange({ ...filter, type: type || undefined })} />
    <Input label="カード名" value={filter.name} onChange={(name) => onChange({ ...filter, name })} />
    {filter.name && <Input label="または別のカード名" value={filter.alternateName} onChange={(alternateName) => onChange({ ...filter, alternateName })} />}
    <Check label="イベントもすべて含める" checked={filter.orEvent} onChange={(orEvent) => onChange({ ...filter, orEvent })} />
    <Input label="除外するカード名" value={filter.exceptName} onChange={(exceptName) => onChange({ ...filter, exceptName })} />
    <Input label="タグ（#を除く）" value={filter.tag} onChange={(tag) => onChange({ ...filter, tag })} />
    <Dropdown label="色" items={{ '': '指定なし', ...colorOptions }} value={filter.color ?? ''} onChange={(color) => onChange({ ...filter, color: color || undefined })} />
    <Dropdown label="持たない色" items={{ '': '指定なし', ...colorOptions }} value={filter.exceptColor ?? ''}
      onChange={exceptColor => onChange({ ...filter, exceptColor: exceptColor || undefined })} />
    <Dropdown label="向き" items={{ '': '指定なし', ...directions }} value={filter.facing ?? ''} onChange={(facing) => onChange({ ...filter, facing: facing || undefined })} />
    <Dropdown label="公開状態" items={{ '': '指定なし', up: '表', down: '裏' }} value={filter.face ?? ''} onChange={(face) => onChange({ ...filter, face: face || undefined })} />
    <NumberInput label="最小Lv" value={filter.minLevel} onChange={(minLevel) => onChange({ ...filter, minLevel })} />
    <NumberInput label="最大Lv" value={filter.maxLevel} onChange={(maxLevel) => onChange({ ...filter, maxLevel })} />
    <NumberInput label="最大パワー" value={filter.maxPower} onChange={(maxPower) => onChange({ ...filter, maxPower })} />
    <NumberInput label="元々のパワーの下限" value={filter.minBasePower} onChange={(minBasePower) => onChange({ ...filter, minBasePower })} />
    {filter.tag && <Input label="または別のタグ" value={filter.alternateTag} onChange={(alternateTag) => onChange({ ...filter, alternateTag })} />}
    <Check label="このカードと同じ色を持つ" checked={filter.sharedColor} onChange={(sharedColor) => onChange({ ...filter, sharedColor })} />
    <Check label="このカードと同じタグ" checked={filter.sharedTag} onChange={(sharedTag) => onChange({ ...filter, sharedTag })} />
    <Check label="このカードを除く" checked={filter.otherThanSource} onChange={(otherThanSource) => onChange({ ...filter, otherThanSource })} />
  </div>
}

function SelectionFields({ query, refs, onChange }: { query: Selection; refs: Record<string, string>; onChange: (query: Selection) => void }) {
  return <div className="space-y-2 rounded border border-gray-200 p-2">
    <div className="grid gap-2 sm:grid-cols-3">
      <Dropdown label="どちらのカードか" items={ownOther} value={query.side} onChange={(side) => onChange({ ...query, side })} />
      <Dropdown label="前の手順のカードに限定" items={{ '': '指定なし', ...refs }} value={query.from ?? ''} onChange={(from) => onChange({ ...query, from: from || undefined })} />
      <Dropdown label="前の手順で選んだカードを除外" items={{ '': '指定なし', ...refs }} value={query.exclude ?? ''} onChange={(exclude) => onChange({ ...query, exclude: exclude || undefined })} />
      <Dropdown label="Lvの基準にするカード" items={{ '': '指定なし', ...refs }} value={query.levelFrom ?? ''}
        onChange={levelFrom => onChange({ ...query, levelFrom: levelFrom || undefined, levelOffset: levelFrom ? query.levelOffset : undefined })} />
      {query.levelFrom && <NumberInput label="基準のカードとのLvの差" value={query.levelOffset ?? 0}
        onChange={levelOffset => onChange({ ...query, levelOffset })} />}
      <Dropdown label="同じタグを持つ基準のカード" items={{ '': '指定なし', ...refs }} value={query.sharedTagFrom ?? ''}
        onChange={sharedTagFrom => onChange({ ...query, sharedTagFrom: sharedTagFrom || undefined })} />
      <NumberInput label="合計Lvの上限" value={query.levelBudget} onChange={levelBudget => onChange({ ...query, levelBudget })} />
      <Dropdown label="Lvを合計する選択" items={{ '': '指定なし', ...refs }} value={query.combinedWith ?? ''} onChange={combinedWith => onChange({ ...query, combinedWith: combinedWith || undefined })} />
    </div>
    <fieldset className="flex flex-wrap gap-x-3 gap-y-1"><legend className="text-xs font-semibold">選べる領域</legend>
      {(Object.keys(zones) as Zone[]).map((zone) =>
        <Check key={zone} label={zones[zone]} checked={query.zones.includes(zone)}
          onChange={(checked) => onChange({ ...query, zones: checked ? [...query.zones, zone] : query.zones.filter((item) => item !== zone) })} />)}
    </fieldset>
    <details open={!!(query.type || query.name || query.tag || query.facing || query.face || query.sharedTag || query.exceptName || query.maxLevel !== undefined || query.maxPower !== undefined)}>
      <summary className="cursor-pointer text-sm font-semibold">カードの条件</summary>
      <div className="pt-2"><FilterFields filter={query} onChange={(filter) => onChange({ ...query, ...filter })} /></div>
    </details>
  </div>
}

function newCondition(kind: Condition['kind'], refs: Record<string, string>): Condition {
  switch (kind) {
    case 'count': return { kind, minimum: 1, query: emptyQuery() }
    case 'sameLevel': return { kind, minimum: 3, from: Object.keys(refs).at(-1) ?? '@self' }
    case 'did': return { kind, minimum: 1, step: '' }
    case 'enteredThisTurn': return { kind }
    case 'declaredColor': return { kind, from: Object.keys(refs).at(-1) ?? '@self' }
  }
}

function ConditionFields({ item, refs, results, onChange }: {
  item: Condition; refs: Record<string, string>; results: Record<string, string>; onChange: (condition: Condition) => void
}) {
  return <div className="space-y-2">
    <Dropdown label="条件の種類" items={initialConditions} value={item.kind} onChange={(kind) => onChange(newCondition(kind, refs))} />
    {'minimum' in item && <NumberInput label="最低枚数" value={item.minimum} onChange={(minimum) => onChange({ ...item, minimum: minimum ?? 1 })} />}
    {item.kind === 'count' && <SelectionFields query={item.query} refs={refs} onChange={(query) => onChange({ ...item, query })} />}
    {item.kind === 'sameLevel' && <Dropdown label="Lvを比較する選択" items={refs} value={item.from} onChange={(from) => onChange({ ...item, from })} />}
    {item.kind === 'declaredColor' && <Dropdown label="宣言した色と比較するカード" items={refs}
      value={item.from} onChange={from => onChange({ ...item, from })} />}
    {item.kind === 'sameLevel' && <NumberInput label="全員の指定Lv（空欄なら同じLv）" value={item.level} onChange={level => onChange({ ...item, level })} />}
    {item.kind === 'did' && <Dropdown label="結果の名前" items={{ '': '選択してください', ...results }} value={item.step} onChange={(step) => onChange({ ...item, step })} />}
  </div>
}

function newStep(kind: Step['kind'], index: number): Step {
  const from = '@self'
  switch (kind) {
    case 'draw': return { kind, side: 'own', count: 1 }
    case 'look': return { kind, key: '見たカード ' + index, side: 'own', count: 3, viewer: 'own' }
    case 'pick': return { kind, key: 'カードを選ぶ ' + index, chooser: 'own', query: emptyQuery(), count: 1 }
    case 'selectAll': return { kind, key: '条件に合うカード ' + index, query: emptyQuery() }
    case 'declareColor': return { kind }
    case 'show': return { kind, from, viewer: 'both' }
    case 'move': return { kind, from, to: 'log' }
    case 'turn': return { kind, from, facing: 'ready' }
    case 'combatPower':
    case 'power': return { kind, from, amount: 0 }
    case 'colors': return { kind, from, colors: [...colors] }
    case 'if': return { kind, condition: { kind: 'enteredThisTurn' }, steps: [] }
    case 'mill': return { kind, key: 'ログに置いたカード ' + index }
    case 'comparePower':
    case 'returnStack':
    case 'shuffle':
    case 'clearField':
    case 'cancelBattle': return { kind }
    default: return { kind, from }
  }
}

function StepList({ steps, previous = [], update, cost = false }: {
  steps: Step[]; previous?: Step[]; update: (steps: Step[]) => void; cost?: boolean
}) {
  const items = cost ? { pick: stepLabels.pick, move: stepLabels.move, turn: stepLabels.turn } : stepLabels
  const [kind, setKind] = useState<Step['kind']>(cost ? 'pick' : 'draw')
  return <div className="space-y-2">
    {steps.map((step, index) => {
      const past = [...previous, ...steps.slice(0, index)]
      const refs = { ...basicRefs, ...Object.fromEntries(past.flatMap((entry) => 'key' in entry ? [[entry.key, entry.key]] : [])) }
      const results = Object.fromEntries(past.flatMap((entry) => 'result' in entry && entry.result ? [[entry.result, entry.result]] : []))
      const change = (value: Step) => update(steps.map((entry, pos) => pos === index ? value : entry))
      const shift = (by: number) => {
        const copy = [...steps]
        ;[copy[index], copy[index + by]] = [copy[index + by], copy[index]]
        update(copy)
      }
      return <fieldset key={index} className="space-y-2 rounded border border-gray-300 p-2">
        <legend className="px-1 text-sm font-bold">{index + 1}. {stepLabels[step.kind]}</legend>
        <div className="flex justify-end gap-1">
          <button className={smallButton} type="button" disabled={index === 0} onClick={() => shift(-1)}>上へ</button>
          <button className={smallButton} type="button" disabled={index === steps.length - 1} onClick={() => shift(1)}>下へ</button>
          <button className={smallButton} type="button" onClick={() => update(steps.filter((_, pos) => pos !== index))}>削除</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {'key' in step && <Input label="この選択の名前" value={step.key} onChange={(key) => change({ ...step, key })} />}
          {'from' in step && <Dropdown label="どのカードを処理するか" items={refs} value={step.from} onChange={(from) => change({ ...step, from })} />}
          {'count' in step && <NumberInput label="枚数" value={step.count} onChange={(count) => change({ ...step, count: count ?? 0 })} />}
          {(step.kind === 'draw' || step.kind === 'look') && <Dropdown label="どちらの山札か" items={ownOther} value={step.side} onChange={(side) => change({ ...step, side })} />}
          {(step.kind === 'look' || step.kind === 'show') && <Dropdown label="誰が見られるか" items={viewers} value={step.viewer} onChange={(viewer) => change({ ...step, viewer })} />}
          {step.kind === 'draw' && <Check label="手札が指定枚数になるまで" checked={step.until} onChange={(until) => change({ ...step, until })} />}
          {step.kind === 'returnStack' && <Check label="ステージとその下を戻す" checked={step.stage} onChange={(stage) => change({ ...step, stage })} />}
          {step.kind === 'playEvent' && <Check label="発動後に山札の下へ" checked={step.bottom} onChange={(bottom) => change({ ...step, bottom })} />}
          {step.kind === 'restrict' && <Check label="攻撃も禁止" checked={step.attack} onChange={(attack) => change({ ...step, attack })} />}
          {step.kind === 'pick' && <Dropdown label="誰が選ぶか" items={ownOther} value={step.chooser} onChange={(chooser) => change({ ...step, chooser })} />}
          {step.kind === 'pick' && !cost && <Check label="見送れる（指定枚数まで）" checked={step.optional} onChange={(optional) => change({ ...step, optional })} />}
          {step.kind === 'pick' && <Check label="指定枚数の候補が必要" checked={step.exact} onChange={(exact) => change({ ...step, exact })} />}
          {step.kind === 'move' && <Dropdown label="移動先" items={zones} value={step.to} onChange={(to) => change({ ...step, to })} />}
          {step.kind === 'move' && step.to === 'deck' && <>
            <Dropdown label="山札のどこに置くか" items={{ top: '上', bottom: '下', ask: 'まとめて上か下を選ぶ', separate: '1枚ずつ上か下を選ぶ' }}
              value={step.position ?? 'bottom'} onChange={(position) => change({ ...step, position })} />
            <Check label="並べる順番を指定する" checked={step.ordered} onChange={(ordered) => change({ ...step, ordered })} />
            <Dropdown label="位置・順番を誰が選ぶか" items={ownOther} value={step.chooser ?? 'own'} onChange={(chooser) => change({ ...step, chooser })} />
          </>}
          {(step.kind === 'turn' || step.kind === 'move' && (step.to === 'field' || step.to === 'stage')) &&
            <Dropdown label="処理後の向き" items={directions} value={step.facing ?? 'ready'} onChange={(facing) => change({ ...step, facing })} />}
          {(step.kind === 'turn' || step.kind === 'move') && <Input label="結果の名前（後の条件に使う場合）" value={step.result} onChange={(result) => change({ ...step, result })} />}
          {step.kind === 'combatPower' && <NumberInput label="バトル中の増減" value={step.amount} onChange={amount => change({ ...step, amount: amount ?? 0 })} />}
          {step.kind === 'power' && <>
            <NumberInput label="パワーの増減" value={step.amount} onChange={(amount) => change({ ...step, amount: amount ?? 0 })} />
            <Dropdown label="さらにパワーを合計するカード" items={{ '': 'なし', ...refs }} value={step.addPowerFrom ?? ''} onChange={(ref) => change({ ...step, addPowerFrom: ref || undefined })} />
          </>}
          {step.kind === 'colors' && <fieldset className="flex flex-wrap gap-2"><legend className="text-xs">得る色</legend>
            {colors.map((color) => <Check key={color} label={color} checked={step.colors.includes(color)} onChange={(enabled) =>
              change({ ...step, colors: enabled ? [...step.colors, color] : step.colors.filter((entry) => entry !== color) })} />)}
          </fieldset>}
          {step.kind === 'specialCall' && <Check label="裏向きのカラーに限定" checked={step.faceDownOnly} onChange={(faceDownOnly) => change({ ...step, faceDownOnly })} />}
        </div>
        {(step.kind === 'pick' || step.kind === 'selectAll') && <SelectionFields query={step.query} refs={refs} onChange={(query) => change({ ...step, query })} />}
        {step.kind === 'if' && <>
          <ConditionFields item={step.condition} refs={refs} results={results} onChange={(condition) => change({ ...step, condition })} />
          <Check label="この条件を満たさないときに処理する" checked={step.negate} onChange={(negate) => change({ ...step, negate })} />
          <StepList steps={step.steps} previous={past} update={(children) => change({ ...step, steps: children })} />
        </>}
      </fieldset>
    })}
    <div className="flex flex-wrap items-end gap-2">
      <Dropdown label={cost ? '追加コストの種類' : '手順の種類'} items={items as Record<Step['kind'], string>} value={kind} onChange={setKind} />
      <button type="button" className={smallButton} onClick={() => update([...steps, newStep(kind, previous.length + steps.length + 1)])}>{cost ? 'コスト手順を追加' : '手順を追加'}</button>
    </div>
  </div>
}

function describeSteps(steps: Step[], level = 0): string[] {
  return steps.flatMap((step) => {
    const fields = [
      'from' in step ? '対象 ' + (basicRefs[step.from as keyof typeof basicRefs] ?? step.from) : '',
      'side' in step ? ownOther[step.side] : '',
      'count' in step ? step.count + '枚' : '',
      'viewer' in step ? '見る側 ' + viewers[step.viewer] : '',
      'chooser' in step && step.chooser ? '選ぶ側 ' + ownOther[step.chooser] : '',
      'query' in step ? step.query.zones.map((zone) => zones[zone]).join('／') + (step.query.tag ? ' #' + step.query.tag : '') : '',
      'query' in step && step.query.sharedTagFrom ? '「' + step.query.sharedTagFrom + '」と共通のタグ' : '',
      'to' in step ? '移動先 ' + zones[step.to] : '',
      'position' in step && step.position ? ({ top: '上', bottom: '下', ask: 'まとめて上か下', separate: '1枚ずつ上か下' })[step.position] : '',
      'optional' in step && step.optional ? '見送り可' : '',
      'key' in step ? '「' + step.key + '」に記録' : '',
      'condition' in step ? initialConditions[step.condition.kind] : '',
      'amount' in step ? step.amount.toLocaleString('ja-JP') : '',
    ].filter(Boolean)
    return ['　'.repeat(level) + stepLabels[step.kind] + (fields.length ? '（' + fields.join('、') + '）' : ''),
      ...(step.kind === 'if' ? describeSteps(step.steps, level + 1) : [])]
  })
}

function newEffect(card: Card): Effect {
  return { id: crypto.randomUUID(), label: '新しい効果', timing: card.type === 'event' ? 'event' : 'enter', steps: [] }
}

function sampleEffect(card: Card): Effect {
  return { ...newEffect(card), label: '山札の上3枚から1枚を手札へ', steps: [
    { kind: 'look', key: '見た3枚', side: 'own', count: 3, viewer: 'own' },
    { kind: 'pick', key: '手札に加えるカード', chooser: 'own', query: { side: 'own', zones: ['deck'], from: '見た3枚' }, count: 1 },
    { kind: 'move', from: '手札に加えるカード', to: 'hand' },
    { kind: 'move', from: '見た3枚', to: 'deck', position: 'ask', ordered: true },
  ] }
}

export function BattleEffectEditor({ card, onChange }: { card: Card; onChange: (definition: BattleDefinition) => void }) {
  const value = card.battle ?? defaultDefinition
  const [practice, setPractice] = useState<Session>()
  const [message, setMessage] = useState('')
  const errors = definitionErrors(value)
  const patch = (change: Partial<BattleDefinition>) => onChange({ ...value, ...change })
  function practiceEffect(effect: Effect) {
    const test = { ...card, battle: { ...value, status: 'ready' as const, effects: [effect] } }
    const issues = definitionErrors(test.battle)
    if (issues.length) {
      setMessage(issues.join('／'))
      return
    }
    setMessage('')
    setPractice(startPractice(test, effect.id))
  }
  return (
    <section className="my-4 space-y-3 rounded-lg border border-indigo-300 bg-indigo-50/60 p-3" aria-label="対戦用の効果">
      <h2 className="text-base font-bold">対戦用の効果</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        <Dropdown label="対戦用の登録状態" items={battleStatuses} value={value.status} onChange={(status) => patch({ status })} />
        <Input label="裁定・確認メモ" value={value.note} onChange={(note) => patch({ note })} />
        <NumberInput label="山札にある間のLv（変わる場合）" value={value.deckLevel} onChange={(deckLevel) => patch({ deckLevel })} />
      </div>
      <Check label="ブロッカーを持つ" checked={value.blocker} onChange={(blocker) => patch({ blocker })} />
      <details open={!!(value.passive || value.doubleEventCost || value.replaceLossTag || value.ownTurnAllyPower !== undefined)}>
        <summary>常時能力・置換・コスト</summary>
        <NumberInput label="自分のターン中、ほかの味方ライバーのパワー増減" value={value.ownTurnAllyPower}
          onChange={ownTurnAllyPower => patch({ ownTurnAllyPower })} />
        <Check label="同じタグのイベントで2枚分のコストにできる" checked={value.doubleEventCost} onChange={doubleEventCost => patch({ doubleEventCost })} />
        <Input label="各ターン初回の攻撃によるログ移動を手札で置き換えるタグ" value={value.replaceLossTag} onChange={replaceLossTag => patch({ replaceLossTag })} />
        <Dropdown label="常時パワー" items={{ none: 'なし', self: '指定Lv以上の味方がいる間に自身を強化', allies: '相手ターンにヨコなら味方を強化' }}
          value={!value.passive ? 'none' : value.passive.minLevel !== undefined ? 'self' : 'allies'}
          onChange={kind => patch({ passive: kind === 'none' ? undefined : { tag: '', amount: 1000, minLevel: kind === 'self' ? 1 : undefined } })} />
        {value.passive && <>
          <Input label="常時能力のタグ" value={value.passive.tag} onChange={tag => patch({ passive: { ...value.passive!, tag } })} />
          <NumberInput label="パワー増減" value={value.passive.amount} onChange={amount => patch({ passive: { ...value.passive!, amount: amount ?? 0 } })} />
          {value.passive.minLevel !== undefined
            ? <NumberInput label="味方の最低Lv" value={value.passive.minLevel} onChange={minLevel => patch({ passive: { ...value.passive!, minLevel: minLevel ?? 0 } })} />
            : <Input label="強化から除外する名前" value={value.passive.exceptName} onChange={exceptName => patch({ passive: { ...value.passive!, exceptName } })} />}
        </>}
      </details>
      {value.effects.map((effect, index) => {
        const save = (entry: Effect) => patch({ effects: value.effects.map((old, pos) => pos === index ? entry : old) })
        return <details key={effect.id} open className="rounded border border-indigo-200 bg-white p-3">
          <summary className="cursor-pointer font-semibold">{effect.label} · {timings[effect.timing]}</summary>
          <div className="mt-3 space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="効果の名前" value={effect.label} onChange={(label) => save({ ...effect, label })} />
              <Dropdown label="発動タイミング" items={timings} value={effect.timing} onChange={(timing) => save({ ...effect, timing })} />
              <Dropdown label="どちらのターンか" items={{ '': '指定なし', ...ownOther }} value={effect.turn ?? ''} onChange={(turn) => save({ ...effect, turn: turn || undefined })} />
              <Dropdown label="きっかけのカード・側" items={{ '': 'タイミングの既定値', ...subjects }} value={effect.subject ?? ''} onChange={(subject) => save({ ...effect, subject: subject || undefined })} />
              {effect.timing === 'trigger' && <Dropdown label="トリガーの色" items={{ '': '選択してください', ...colorOptions }} value={effect.triggerColor ?? ''} onChange={(triggerColor) => save({ ...effect, triggerColor: triggerColor || undefined })} />}
              {effect.timing === 'moved' && <>
                <Dropdown label="移動元" items={{ '': '指定なし', ...zones }} value={effect.fromZone ?? ''} onChange={(fromZone) => save({ ...effect, fromZone: fromZone || undefined })} />
                <Dropdown label="移動先" items={{ '': '指定なし', ...zones }} value={effect.toZone ?? ''} onChange={(toZone) => save({ ...effect, toZone: toZone || undefined })} />
              </>}
              <Check label="任意効果（発動を見送れる）" checked={effect.optional} onChange={(optional) => save({ ...effect, optional })} />
              <Check label="ターン1回" checked={effect.once} onChange={(once) => save({ ...effect, once })} />
              <Check label="各ターン最初の機会だけ" checked={effect.firstOnly} onChange={firstOnly => save({ ...effect, firstOnly })} />
              <Check label="自分の効果による移動だけ" checked={effect.ownEffect} onChange={ownEffect => save({ ...effect, ownEffect })} />
              <Check label="相手のカラーがすべて表" checked={effect.requireAllFaceUp} onChange={requireAllFaceUp => save({ ...effect, requireAllFaceUp })} />
            </div>
            <details><summary className="cursor-pointer text-sm font-bold">きっかけ・発動条件を指定</summary>
              <div className="mt-2 space-y-2">
                <p className="text-sm font-bold">きっかけになったカードの条件</p>
                <FilterFields filter={effect.subjectFilter ?? {}} onChange={(subjectFilter) => save({ ...effect, subjectFilter })} />
                <p className="text-sm font-bold">その行動の相手／対象の条件</p>
                <FilterFields filter={effect.eventTarget ?? {}} onChange={(eventTarget) => save({ ...effect, eventTarget })} />
                {(effect.conditions ?? []).map((item, pos) => <div key={pos} className="rounded border border-gray-200 p-2">
                  <ConditionFields item={item} refs={basicRefs} results={{}} onChange={(condition) => save({
                    ...effect, conditions: effect.conditions?.map((entry, entryIndex) => pos === entryIndex ? condition : entry),
                  })} />
                  <button type="button" className={smallButton} onClick={() => save({ ...effect, conditions: effect.conditions?.filter((_, entryIndex) => pos !== entryIndex) })}>条件を削除</button>
                </div>)}
                <button type="button" className={smallButton} onClick={() => save({ ...effect, conditions: [...(effect.conditions ?? []), newCondition('count', basicRefs)] })}>発動条件を追加</button>
              </div>
            </details>
            <details open={!!effect.costs?.length}><summary className="cursor-pointer text-sm font-bold">追加コスト</summary>
              <StepList cost steps={effect.costs ?? []} update={(costs) => save({ ...effect, costs: costs as Effect['costs'] })} />
            </details>
            <h3 className="text-sm font-bold">実行する手順</h3>
            <StepList steps={effect.steps} previous={effect.costs} update={(steps) => save({ ...effect, steps })} />
            <div className="rounded border border-gray-200 bg-gray-50 p-2 text-sm">
              <h3 className="font-bold">保存前の確認</h3>
              <p>{timings[effect.timing]}に{effect.optional ? '任意で' : '必ず'}発動{effect.once ? '（ターン1回）' : ''}</p>
              {!!effect.costs?.length && <p className="whitespace-pre-line">{'追加コスト\n' + describeSteps(effect.costs).join('\n')}</p>}
              <ol className="ml-5 list-decimal">{describeSteps(effect.steps).map((line, pos) => <li key={pos}>{line}</li>)}</ol>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={smallButton} onClick={() => practiceEffect(effect)}>練習盤面で試す</button>
              <button type="button" className={smallButton} onClick={() => patch({ effects: [...value.effects, { ...structuredClone(effect), id: crypto.randomUUID(), label: effect.label + 'の複製' }] })}>効果を複製</button>
              <button type="button" className={smallButton} onClick={() => patch({ effects: value.effects.filter((entry) => entry.id !== effect.id) })}>効果を削除</button>
            </div>
          </div>
        </details>
      })}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={smallButton} onClick={() => patch({ effects: [...value.effects, newEffect(card)] })}>効果を追加</button>
        <button type="button" className={smallButton} onClick={() => patch({ effects: [...value.effects, sampleEffect(card)] })}>ひな形を追加（山札の上から選ぶ）</button>
      </div>
      {!!errors.length && <ul className="list-inside list-disc text-sm text-red-700">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      {practice && <div className="fixed inset-0 z-30 overflow-auto bg-black/40 p-4" onKeyDown={(event) => { if (event.key === 'Escape') setPractice(undefined) }}>
        <section role="dialog" aria-modal="true" aria-label="効果の練習盤面" className="mx-auto min-w-[850px] max-w-7xl rounded-xl bg-gray-100 p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">効果の練習盤面</h2>
            <button type="button" autoFocus className={smallButton} onClick={() => setPractice(undefined)}>練習盤面を閉じる</button></div>
          <BattleBoard session={practice} onCommand={(command) => setPractice((current) => current && dispatch(current, command))} imageSource={practiceImage} />
        </section>
      </div>}
    </section>
  )
}

async function practiceImage(): Promise<null> { return null }

