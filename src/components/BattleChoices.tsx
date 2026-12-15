import type { FocusEvent, PointerEvent } from 'react'
import { validAnswer } from '../lib/battle/engine'
import { cardFor, colorsOf, isPublic, labelOf, pieceOption, type BattleState, type Option, type Pending } from '../lib/battle/state'
import { BattleCardImage, type BattleImageSource } from './BattleCardImage'

type PreviewEvent = FocusEvent<HTMLElement> | PointerEvent<HTMLElement>

interface ChoiceProps {
  state: BattleState
  pending: Pending
  viewed: string[]
  picked: string[]
  central: boolean
  source: BattleImageSource
  onPreview: (id: string, event: PreviewEvent) => void
  onClearPreview: () => void
  onHighlight: (id?: string) => void
  onPick: (key: string) => void
  costBlocked: (id: string) => boolean
  onConfirm: (keys: string[]) => void
  onReset: () => void
  onReview: () => void
}

export function BattleChoices(props: ChoiceProps) {
  const { state, pending, viewed, picked, central, source, onPreview, onClearPreview, onHighlight, onPick, costBlocked, onConfirm, onReset, onReview } = props
  const options = new Map(pending.options.map((option) => [option.key, option]))
  const flowJob = state.flow?.job
  const sourcePiece = flowJob && state.pieces[flowJob.source]
  const effectCard = sourcePiece && isPublic(sourcePiece) ? cardFor(state, sourcePiece) : undefined
  const canSee = (id: string) => {
    const piece = state.pieces[id]
    return piece && (piece.color ? piece.faceUp : isPublic(piece) || viewed.includes(id)
      || piece.owner === pending.side && (piece.zone === 'hand' || piece.zone === 'set'))
  }
  const images = central ? centralCards(state, pending, viewed) : []
  const explain = pending.ordered ? '戻した後の並びを上から順に選んでください。' : pending.reason
  const skipName = pending.resume.kind === 'pick' && images.some((id) => state.pieces[id].zone === 'deck') ? '加えない・選ばない' : '見送る'
  const controls = pending.options.filter((option) => !images.includes(option.key))
  const resume = pending.resume
  const caller = resume.kind === 'call' || resume.kind === 'specialCall' ? state.pieces[resume.actor.id] : undefined
  const callColors = caller ? colorsOf(state, caller) : []

  function optionCard(id: string) {
    const candidate = options.get(id)
    const visible = canSee(id)
    const piece = state.pieces[id]
    const card = visible ? cardFor(state, piece) : undefined
    const logCardId = piece.zone === 'log' ? card?.id : undefined
    const option = candidate ?? pieceOption(state, id, pending.side)
    const position = picked.indexOf(id)
    const content = (
      <>
        {card ? <BattleCardImage card={card} piece={piece} source={source} large /> : (
          <span className="block text-xs font-bold">{option.label}</span>
        )}
        {logCardId && <span className="mt-1 block text-center text-[10px] font-medium text-text-muted">{logCardId}</span>}
        {position >= 0 && pending.ordered && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-white">{position + 1}</span>}
      </>
    )
    const style = 'relative w-32 max-w-full self-start rounded-lg border p-1.5 text-left '
    if (!candidate) {
      return <div key={id} className={style + 'border-border bg-background'} tabIndex={card ? 0 : undefined}
        onPointerEnter={(event) => { if (card) onPreview(id, event) }} onPointerLeave={onClearPreview}
        onFocus={(event) => { if (card) onPreview(id, event) }} onBlur={onClearPreview}>{content}
        {pending.resume.kind === 'pick' && <p className="text-[11px] text-text-muted">選択対象外</p>}
      </div>
    }
    return (
      <button type="button" key={id} data-option-key={id} aria-label={option.label} aria-description={[option.detail, logCardId].filter(Boolean).join('、') || undefined} aria-pressed={pending.max > 1 ? position >= 0 : undefined}
        className={style + (position >= 0 ? 'border-primary bg-sky-light ring-1 ring-primary' : 'border-secondary bg-surface hover:bg-sky-light')}
        onClick={() => onPick(id)}
        onPointerEnter={(event) => { if (visible) onPreview(id, event) }} onPointerLeave={onClearPreview}
        onFocus={(event) => { if (visible) onPreview(id, event) }} onBlur={onClearPreview}>
        {content}
      </button>
    )
  }

  function button(option: Option) {
    const selected = picked.includes(option.key)
    const piece = option.piece ? state.pieces[option.piece] : undefined
    const onField = piece?.zone === 'field'
    const card = piece && (resume.kind === 'cost' || onField) && canSee(piece.id) ? cardFor(state, piece) : undefined
    const position = onField && piece ? state.players[piece.owner].zones.field.indexOf(piece.id) + 1 : undefined
    const location = position ? (piece?.owner === pending.side ? '自分の場 ' : '相手の場 ') + position + '番' : '手札'
    const match = caller && piece?.faceUp && piece.color
      ? callColors.includes(piece.color) ? '対応色' : '対応外'
      : undefined
    return <button type="button" key={option.key} data-option-key={option.key}
      disabled={costBlocked(option.key)}
      aria-label={match ? option.label : undefined} aria-description={match}
      aria-pressed={pending.max > 1 ? selected : undefined}
      className={'rounded-md border p-2 text-left text-sm enabled:hover:border-primary disabled:opacity-50 '
        + (card ? 'flex items-center gap-2 ' : '') + (selected ? 'border-primary bg-sky-light' : 'border-border')}
      onPointerEnter={() => { if (onField) onHighlight(piece.id) }} onPointerLeave={() => onHighlight()}
      onFocus={() => { if (onField) onHighlight(piece.id) }} onBlur={() => onHighlight()}
      onClick={() => onPick(option.key)}>
      {piece && card ? (
        <>
          <span className="relative aspect-[63/88] w-8 shrink-0 rounded border border-border bg-background">
            <BattleCardImage card={card} piece={{ ...piece, rested: false }} source={source} />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold">{option.label}</span>
            <span className="block text-xs text-text-muted">{location} · {card.id}{option.detail ? ' · ' + option.detail : ''}</span>
          </span>
        </>
      ) : (
        <>{pending.ordered && selected ? picked.indexOf(option.key) + 1 + ' · ' : ''}{option.label}
          {option.detail && <span className="ml-2 text-xs text-text-muted">{option.detail}</span>}
          {match && <span className={'ml-2 rounded px-1 text-xs font-semibold ' + (match === '対応色' ? 'bg-sky-light text-primary' : 'bg-background text-text-muted')}>{match}</span>}</>
      )}
    </button>
  }

  return (
    <section aria-label="選択待ち"
      className={'rounded-xl border border-primary bg-surface p-3 ' + (central ? 'max-h-[70vh] overflow-auto shadow-xl' : '')}>
      <p className="text-xs font-bold text-primary">操作する側 · {state.players[pending.side].name}</p>
      <h2 className="mt-1 font-bold">{pending.prompt}</h2>
      {caller && <p className="mt-2 rounded bg-sky-light p-2 text-xs">
        <span className="block font-bold">{labelOf(state, caller)}</span>
        対応色 {callColors.length ? callColors.join(' · ') : 'なし'}
      </p>}
      {pending.resume.kind === 'mulligan' && <p className="mt-1 text-sm text-text-muted">
        {pending.side === state.first ? '先攻' : '後攻'}の手札 {state.players[pending.side].zones.hand.length}枚
      </p>}
      {central && effectCard && (
        <div className="mt-2 rounded-md bg-sky-light p-2 text-xs">
          <p className="font-bold">{effectCard.name} · {flowJob?.effect.label}</p>
          {effectCard.text && <p className="mt-1 whitespace-pre-line leading-relaxed">{effectCard.text}</p>}
        </div>
      )}
      {explain && <p className="mt-2 text-xs text-text-muted">{explain}</p>}
      {!!images.length && <div className="mt-2 flex flex-wrap justify-center gap-2" aria-label="確認できるカード">
        {images.map(optionCard)}
      </div>}
      {!!controls.length && <div className="mt-2 grid max-h-[32vh] gap-1 overflow-auto p-px">
        {resume.kind === 'cost' ? (resume.fieldMustLeave ? ['field', 'hand'] : ['hand', 'field']).map((zone) => {
          const group = controls.filter(({ piece }) => piece && state.pieces[piece].zone === zone)
          if (!group.length) return null
          const title = zone === 'field' ? 'フィールド' : '手札'
          return <section key={zone} aria-label={title} className="grid gap-1">
            <h3 className="sticky top-0 z-10 bg-surface px-1 py-0.5 text-xs font-bold text-text-muted">{title}</h3>
            {group.map(button)}
          </section>
        }) : controls.map(button)}
      </div>}
      <div className="mt-2 flex flex-wrap gap-2">
        {pending.max > 1 && <button type="button" disabled={!picked.length || !validAnswer(state, picked)} onClick={() => onConfirm(picked)}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-bold text-white disabled:opacity-40">選択を確定（{picked.length} / {pending.max}）</button>}
        {pending.max > 1 && <button type="button" disabled={!picked.length} onClick={onReset}
          className="rounded-md border border-border px-3 py-1.5 text-sm font-bold disabled:opacity-40">選択をリセット</button>}
        {pending.min === 0 && <button type="button" onClick={() => onConfirm([])}
          className="rounded-md border border-border px-3 py-1.5 text-sm font-bold">{skipName}</button>}
        {central && <button type="button" onClick={onReview} className="rounded-md border border-border px-3 py-1.5 text-sm font-bold">盤面を確認</button>}
      </div>
    </section>
  )
}

function centralCards(state: BattleState, pending: Pending, viewed: string[]): string[] {
  switch (pending.resume.kind) {
    case 'acknowledge': return viewed
    case 'pick': {
      const candidates = pending.options.flatMap((option) => option.piece ? [option.piece] : [])
      return candidates.some((id) => state.pieces[id].zone === 'deck') ? [...new Set([...viewed, ...candidates])] : candidates
    }
    case 'order': return pending.resume.targets.map((target) => target.id)
    case 'move': return pending.resume.targets.map((target) => target.id)
    default: return []
  }
}

