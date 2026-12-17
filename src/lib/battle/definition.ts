import type { Card, CardType, Color } from '../../types/card'

export const timings = {
  enter: '登場時', event: 'イベント使用時', main: '起動メイン', turnStart: 'ターン開始時',
  start: 'スタートフェイズ開始時', mainStart: 'メインフェイズ開始時', actionStart: 'アクションフェイズ開始時',
  setStart: 'セットフェイズ開始時', turnEnd: 'ターン終了時', ready: 'タテになった時',
  attack: '攻撃した時', attacked: '攻撃された時', call: 'カラーコール宣言時',
  called: 'カラーコールされた時', winBattle: 'バトル勝利時', loseBattle: 'バトルでログに置かれた時',
  callSuccess: 'カラーコール成功時', trigger: 'トリガー', moved: '領域を移った時',
} as const

export const zones = {
  deck: '山札', hand: '手札', field: 'フィールド', stage: 'ステージ', set: 'セット',
  log: 'ログ', channel: 'チャンネル', under: 'チャンネルの下', line: 'カラーライン', rainbow: 'にじエリア',
  stageUnder: 'ステージの下',
} as const
export type Zone = keyof typeof zones
export type Timing = keyof typeof timings
export type RelativeSide = 'own' | 'other'
export type SideRule = RelativeSide | 'either'
export const colors: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']
export const battleStatuses = { none: '効果なし', ready: '対戦対応済み', missing: '未実装', ruling: '裁定未確定' } as const

export interface Filter {
  type?: CardType
  name?: string
  exceptName?: string
  tag?: string
  sharedTag?: boolean
  otherThanSource?: boolean
  color?: Color
  exceptColor?: Color
  minLevel?: number
  maxLevel?: number
  maxPower?: number
  minBasePower?: number
  sharedColor?: boolean
  alternateTag?: string
  alternateName?: string
  combinedWith?: string
  levelBudget?: number
  orEvent?: boolean
  facing?: 'ready' | 'rested'
  face?: 'up' | 'down'
}

export interface Selection extends Filter {
  side: RelativeSide
  zones: Zone[]
  from?: string
  exclude?: string
  levelFrom?: string
  levelOffset?: number
  sharedTagFrom?: Reference
}

export type Condition =
  | { kind: 'count'; query: Selection; minimum: number }
  | { kind: 'sameLevel'; from: string; minimum: number; level?: number }
  | { kind: 'enteredThisTurn' }
  | { kind: 'did'; step: string; minimum: number }
  | { kind: 'declaredColor'; from: Reference }

export type Reference = string // 入力画面で名前を付けた選択、または @self / @event / @target

export type Step =
  | { kind: 'draw'; side: RelativeSide; count: number; until?: boolean }
  | { kind: 'look'; key: string; side: RelativeSide; count: number; viewer: RelativeSide | 'both' }
  | { kind: 'pick'; key: string; chooser: RelativeSide; query: Selection; count: number; optional?: boolean; exact?: boolean }
  | { kind: 'selectAll'; key: string; query: Selection }
  | { kind: 'declareColor' }
  | { kind: 'show'; from: Reference; viewer: RelativeSide | 'both' }
  | { kind: 'move'; from: Reference; to: Zone; position?: 'top' | 'bottom' | 'ask' | 'separate'; ordered?: boolean; facing?: 'ready' | 'rested'; chooser?: RelativeSide; result?: string }
  | { kind: 'face'; from: Reference }
  | { kind: 'turn'; from: Reference; facing: 'ready' | 'rested'; result?: string }
  | { kind: 'power'; from: Reference; amount: number; addPowerFrom?: Reference }
  | { kind: 'protectFromEffectLog'; from: Reference }
  | { kind: 'colors'; from: Reference; colors: Color[] }
  | { kind: 'blockDisabled'; from: Reference }
  | { kind: 'skipReady'; from: Reference }
  | { kind: 'cancelBattle' }
  | { kind: 'shuffle' }
  | { kind: 'returnStack'; stage?: boolean }
  | { kind: 'playEvent'; from: Reference; bottom?: boolean }
  | { kind: 'mill'; key: string }
  | { kind: 'clearField' }
  | { kind: 'comparePower' }
  | { kind: 'combatPower'; from: Reference; amount: number }
  | { kind: 'restrict'; from: Reference; attack?: boolean }
  | { kind: 'specialCall'; from: Reference; faceDownOnly?: boolean }
  | { kind: 'if'; condition: Condition; negate?: boolean; steps: Step[] }

export interface Effect {
  id: string
  label: string
  timing: Timing
  turn?: RelativeSide
  subject?: 'self' | 'own' | 'other' | 'any'
  subjectFilter?: Filter
  eventTarget?: Filter
  fromZone?: Zone
  toZone?: Zone
  triggerColor?: Color
  optional?: boolean
  once?: boolean
  firstOnly?: boolean
  ownEffect?: boolean
  requireAllFaceUp?: boolean
  conditions?: Condition[]
  costs?: Extract<Step, { kind: 'move' | 'turn' | 'pick' }>[]
  steps: Step[]
}

export interface BattleDefinition {
  version: 1
  status: keyof typeof battleStatuses
  effects: Effect[]
  blocker?: boolean
  doubleEventCost?: boolean
  replaceLossTag?: string
  passive?: { amount: number; tag: string; minLevel?: number; exceptName?: string }
  ownTurnAllyPower?: number
  deckLevel?: number
  note?: string
}

export const defaultDefinition: BattleDefinition = { version: 1, status: 'missing', effects: [] }

const references = ['@self', '@event', '@target']
export const stepLabels: Record<Step['kind'], string> = {
  draw: 'ドロー', look: '山札の上を見る', pick: 'カードを選ぶ', show: '選んだカードを見せる',
  selectAll: '条件に合うカードをすべて対象にする', declareColor: '色を1つ宣言する',
  move: '領域を移す', face: 'カラーカードを表にする', turn: '向きを変える',
  power: 'このターン中のパワー変更', colors: 'このターン中色を得る', blockDisabled: 'このターン中ブロッカーを使えなくする',
  protectFromEffectLog: 'このターン中、相手の効果でログに置かれない',
  skipReady: '次のスタートフェイズでタテに戻さない', cancelBattle: 'バトルを中止する', specialCall: 'SPコール',
  shuffle: '自分の山札をシャッフル', clearField: '両側のライバーすべてをログへ',
  returnStack: '下のカードを好きな順番で山札の下へ', playEvent: 'ログのイベントを発動', mill: '山札の上1枚をログへ',
  comparePower: 'パワーが異なる2枚のうち小さい方をログへ', combatPower: 'このバトル中のパワー変更',
  restrict: 'このターン中カラーコールを禁止',
  if: '条件を満たしたときだけ処理する',
}

export function definitionErrors(value: BattleDefinition | undefined): string[] {
  if (!value || value.version !== 1 || !Object.hasOwn(battleStatuses, value.status) || !Array.isArray(value.effects)) {
    return ['効果定義の形式を読み込めません']
  }
  if (value.status !== 'ready') return []
  const issues: string[] = []
  if (!value.effects.length && !value.blocker && !value.doubleEventCost && !value.passive && !value.replaceLossTag
    && value.deckLevel === undefined && value.ownTurnAllyPower === undefined) issues.push('効果か常時適用する能力を入力してください')
  if (value.ownTurnAllyPower !== undefined && !Number.isSafeInteger(value.ownTurnAllyPower)) issues.push('自分のターン中の味方へのパワー増減を確認してください')
  if (value.passive && (!value.passive.tag.trim() || !Number.isFinite(value.passive.amount))) issues.push('常時効果のタグとパワーを確認してください')
  if (new Set(value.effects.map((effect) => effect?.id)).size !== value.effects.length) issues.push('同じ効果IDが重複しています')
  if (value.deckLevel !== undefined && (!Number.isSafeInteger(value.deckLevel) || value.deckLevel < 0)) {
    issues.push('山札にある間のLvは0以上の正確に扱える整数で入力してください')
  }
  for (const effect of value.effects) {
    if (!effect || typeof effect !== 'object') {
      issues.push('効果の形式を確認してください')
      continue
    }
    const known = new Set(references)
    const results = new Set<string>()
    const prefix = effect.label || '効果'
    const issue = (message: string) => issues.push(`${prefix} — ${message}`)
    function checkQuery(query: Selection) {
      if (!Array.isArray(query?.zones) || !query.zones.length || query.zones.some((zone) => !Object.hasOwn(zones, zone))) issue('選択元の領域を指定してください')
      if (query?.zones?.includes('deck') && !query.from) issue('山札から選ぶ前に、見る手順とその選択を指定してください')
      if (query?.from && !known.has(query.from)) issue('先に定義した選択を指定してください')
      if (query?.combinedWith && !known.has(query.combinedWith)) issue('Lvを合計する対象を確認してください')
      if (query?.exclude && !known.has(query.exclude)) issue('除外する選択を確認してください')
      if (query?.levelFrom && !known.has(query.levelFrom)) issue('参照するLvの対象を確認してください')
      if (query?.sharedTagFrom && !known.has(query.sharedTagFrom)) issue('タグを比較する対象を確認してください')
      if (query?.levelOffset !== undefined && (!query.levelFrom || !Number.isSafeInteger(query.levelOffset))) issue('基準のカードとLvの差を確認してください')
    }
    function checkCondition(condition: Condition) {
      if (!condition || !['count', 'sameLevel', 'did', 'enteredThisTurn', 'declaredColor'].includes(condition.kind)) {
        issue('条件の種類を確認してください')
        return
      }
      if (condition.kind === 'count') checkQuery(condition.query)
      if (condition.kind === 'sameLevel' && !known.has(condition.from)) issue('Lvを比べる選択を確認してください')
      if (condition.kind === 'declaredColor' && !known.has(condition.from)) issue('宣言した色と比べるカードを指定してください')
      if (condition.kind === 'did' && !results.has(condition.step)) issue('成否を確認する手順を指定してください')
    }
    function checkSteps(steps: Step[], depth: number) {
      if (!Array.isArray(steps) || depth > 10) {
        issue('手順の形式を確認してください')
        return
      }
      for (const step of steps) {
        if (!step || !Object.hasOwn(stepLabels, step.kind)) {
          issue('未対応の手順が含まれています')
          continue
        }
        if ('from' in step && !known.has(step.from)) issue('処理対象になる選択を指定してください')
        if ('count' in step && (!Number.isInteger(step.count) || step.count < 1 || step.count > 50)) issue('枚数は1〜50で入力してください')
        if (step.kind === 'pick' || step.kind === 'selectAll') checkQuery(step.query)
        if (step.kind === 'move' && !Object.hasOwn(zones, step.to)) issue('移動先を指定してください')
        if ('key' in step) {
          if (!step.key?.trim() || known.has(step.key) || Object.hasOwn(Object.prototype, step.key)) issue('選択には重複しない名前を付けてください')
          known.add(step.key)
        }
        if (step.kind === 'combatPower' && !Number.isFinite(step.amount)) issue('バトル中のパワーを確認してください')
        if (step.kind === 'power' && (!Number.isFinite(step.amount) || step.addPowerFrom && !known.has(step.addPowerFrom))) issue('パワーと参照するカードを確認してください')
        if ('result' in step && step.result) results.add(step.result)
        if (step.kind === 'if') {
          checkCondition(step.condition)
          const previous = [...known]
          const previousResults = [...results]
          checkSteps(step.steps, depth + 1)
          known.clear()
          previous.forEach((key) => known.add(key))
          results.clear()
          previousResults.forEach((key) => results.add(key))
        }
      }
    }
    if (!effect.id || !effect.label?.trim() || !Object.hasOwn(timings, effect.timing)) issue('名前と発動タイミングを指定してください')
    if (effect.timing === 'trigger' && !colors.includes(effect.triggerColor!)) issue('トリガーの色を選んでください')
    if (effect.timing === 'moved' && !effect.fromZone && !effect.toZone) issue('移動元か移動先を指定してください')
    if (!effect.steps?.length) issue('実行する手順を追加してください')
    if (effect.conditions && !Array.isArray(effect.conditions)) issue('発動条件の形式を確認してください')
    else effect.conditions?.forEach(checkCondition)
    if (effect.costs) {
      let paymentStarted = false
      if (Array.isArray(effect.costs)) {
        for (const cost of effect.costs) {
          if (cost?.kind === 'pick' && paymentStarted) issue('追加コストで使うカードは支払いの前にすべて選んでください')
          if (cost?.kind !== 'pick') paymentStarted = true
          if (cost?.kind === 'move' && (cost.ordered || cost.position === 'ask' || cost.position === 'separate')) issue('追加コストの移動は位置と順番を入力時に指定してください')
          if (!cost || !['pick', 'move', 'turn'].includes(cost.kind)) issue('追加コストに使えない手順です')
        }
      }
      checkSteps(effect.costs, 0)
    }
    checkSteps(effect.steps, 0)
  }
  return issues
}

export function battleStatus(card: Card): BattleDefinition['status'] {
  if (!card.battle) return 'missing'
  return definitionErrors(card.battle).length ? 'missing' : card.battle.status
}
