import { useLayoutEffect, useRef, useState, type DragEvent, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { Layers, RotateCcw, Swords } from 'lucide-react'
import { cardActions, nextManualPhase, type ActionKind, type Command } from '../lib/battle/engine'
import { colors, zones, type Zone } from '../lib/battle/definition'
import {
  cardFor, colorsOf, isPublic, labelOf, levelOf, other, phases, powerOf,
  type BattleState, type Piece, type Session, type Side,
} from '../lib/battle/state'
import { COLOR_BG, COLOR_LABEL } from '../lib/cardLabels'
import { BattleCardImage, BattleCardPreview, indexedBattleImage, type BattleImageSource } from './BattleCardImage'
import { BattleChoices } from './BattleChoices'
import { BattleLog } from './BattleLog'
import { BattleLogPileDialog } from './BattleLogPileDialog'

interface Props {
  session: Session
  onCommand: (command: Command) => void
  imageSource?: BattleImageSource
  fillHeight?: boolean
}

type Drop = (event: DragEvent, side: Side, zone: Zone) => void

function Area({ zone, side, onDrop, children, name, heading, compact = false, dropReady = false, className = '' }: {
  zone: Zone
  side: Side
  onDrop: Drop
  children: ReactNode
  name?: string
  heading?: string
  compact?: boolean
  dropReady?: boolean
  className?: string
}) {
  return (
    <section
      aria-label={name ?? zones[zone]}
      data-battle-zone={zone}
      data-drop-ready={dropReady ? 'true' : undefined}
      onDragOver={(event) => {
        if (dropReady) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
        }
      }}
      onDrop={(event) => onDrop(event, side, zone)}
      className={'min-w-0 rounded-lg border px-2 py-1 ' + (dropReady ? 'border-secondary bg-sky-light ring-1 ring-secondary' : 'border-border bg-surface/75') + (compact ? ' ' : ' min-h-14 ') + className}
    >
      <h3 className="mb-1 text-[11px] font-bold text-text-muted">{heading ?? name ?? zones[zone]}</h3>
      {children}
    </section>
  )
}

function dropKind(source: Piece, state: BattleState, side: Side, zone: Zone): ActionKind | undefined {
  if (side === source.owner) {
    if (zone === 'set') return 'set'
    const type = cardFor(state, source)?.type
    if (zone === 'field' && type === 'liver' || zone === 'stage' && type === 'stage' || zone === 'log' && type === 'event') return 'use'
  } else if (zone === 'field') return 'attack'
  else if (zone === 'line') return 'call'
}

export function BattleBoard({ session, onCommand, imageSource = indexedBattleImage, fillHeight = false }: Props) {
  const state = session.state
  const boardRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const board = boardRef.current
    if (!board) return
    const rows = Array.from(board.querySelectorAll<HTMLElement>('[data-field-cards]'))
    function sizeFieldCards() {
      // 両側で収まる高さを使い、手番が変わっても枠の横位置を揃える。
      const height = Math.min(...rows.map((row) => row.clientHeight))
      board?.style.setProperty('--field-card-height', Math.max(0, height) + 'px')
    }
    sizeFieldCards()
    const observer = new ResizeObserver(sizeFieldCards)
    rows.forEach((row) => observer.observe(row))
    return () => observer.disconnect()
  }, [])

  const [draft, setDraft] = useState<{ at: BattleState; values: string[] }>()
  const [menu, setMenu] = useState<{ at: BattleState; id: string }>()
  const [detail, setDetail] = useState<{ at: BattleState; id: string }>()
  const [preview, setPreview] = useState<{ at: BattleState; id: string; anchor: HTMLElement }>()
  const [highlight, setHighlight] = useState<{ at: BattleState; id: string }>()
  const [dragging, setDragging] = useState<{ at: BattleState; id: string }>()
  const [reviewing, setReviewing] = useState<BattleState>()
  const [logPile, setLogPile] = useState<{ at: BattleState; side: Side }>()
  const picked = draft?.at === state ? draft.values : []
  const activeCard = menu?.at === state ? menu.id : undefined
  const inspected = detail?.at === state ? state.pieces[detail.id] : undefined
  const inspectedCard = inspected ? cardFor(state, inspected) : undefined
  const pending = state.pending
  const near = pending?.side ?? state.turn
  const far = other(near)
  const viewer = near
  const views = (state.flow?.views ?? []).filter((view) => view.sides.includes(viewer))
  const viewed = Array.from(new Set(views.flatMap((view) => view.ids)))
  const previewed = preview?.at === state ? state.pieces[preview.id] : undefined
  const previewCard = previewed ? cardFor(state, previewed) : undefined
  const dragSource = dragging?.at === state ? state.pieces[dragging.id] : undefined
  const toPhase = nextManualPhase(state)
  const resume = pending?.resume
  const activeJob = state.flow?.job ?? (resume?.kind === 'accept' ? resume.job : undefined)
  const effectSource = activeJob && state.pieces[activeJob.source]
  const effectCard = effectSource && isPublic(effectSource) ? cardFor(state, effectSource) : undefined
  const centerChoice = resume?.kind === 'mulligan' || resume?.kind === 'order'
    || resume?.kind === 'acknowledge' && viewed.length > 0
    || resume?.kind === 'move' && viewed.length > 0
    || resume?.kind === 'pick' && !!pending?.options.some(({ piece }) => {
      const zone = piece ? state.pieces[piece]?.zone : undefined
      return zone === 'deck' || zone === 'log'
    })

  function showPreview(id: string, event: FocusEvent<HTMLElement> | PointerEvent<HTMLElement>) {
    if (!dragSource && (!('pointerType' in event) || event.pointerType === 'mouse')) {
      setPreview({ at: state, id, anchor: event.currentTarget })
    }
  }

  function readDrop(id: string, side: Side, zone: Zone) {
    const piece = state.pieces[id]
    if (!piece) return undefined
    const kind = dropKind(piece, state, side, zone)
    return cardActions(state, id).find((entry) => entry.kind === kind)
  }

  function dropAvailable(side: Side, zone: Zone) {
    return !!dragSource && !!readDrop(dragSource.id, side, zone)
  }

  function costBlocked(id: string) {
    const piece = state.pieces[id]
    return pending?.resume.kind === 'cost' && pending.resume.fieldMustLeave
      && piece?.zone === 'hand' && piece.owner === pending.side && picked.length === pending.max - 1
      && !picked.includes(id) && !picked.some((key) => state.pieces[key].zone === 'field')
  }

  function toggle(key: string) {
    if (!pending || costBlocked(key)) return
    if (pending.max === 1) {
      onCommand({ kind: 'answer', values: [key] })
      return
    }
    if (picked.includes(key)) setDraft({ at: state, values: picked.filter((value) => value !== key) })
    else if (picked.length < pending.max) setDraft({ at: state, values: [...picked, key] })
  }

  function onDrop(event: DragEvent, side: Side, zone: Zone) {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/x-nijitool-card')
    const action = readDrop(id, side, zone)
    setDragging(undefined)
    if (action) onCommand({ kind: 'action', action })
  }

  function tile(id: string, position?: number) {
    const piece = state.pieces[id]
    const hidden = !!piece.color && !piece.faceUp
    const lineColor = position !== undefined && piece.faceUp ? piece.color : undefined
    const card = !hidden ? cardFor(state, piece) : undefined
    const imageCard = !!card && position === undefined
    const supportCard = piece.zone === 'stage' || piece.zone === 'set' || piece.zone === 'log' || piece.zone === 'under'
    const canPick = !!pending?.options.some((entry) => entry.key === id)
    const actions = cardActions(state, id)
    const label = hidden ? '裏向きのカラー' : labelOf(state, piece)
    const name = piece.color && piece.faceUp ? COLOR_LABEL[piece.color] : label
    const selected = picked.indexOf(id)
    const power = card?.type === 'liver' ? powerOf(state, piece) : undefined
    return (
      <button
        type="button"
        key={id}
        title={lineColor ? (canPick ? position + '番 · ' + lineColor : undefined) : imageCard ? undefined : name}
        aria-label={(position ? position + '番 ' : '') + name + (piece.rested ? ' ヨコ' : '')}
        aria-description={power !== undefined ? 'Lv ' + levelOf(state, piece) + '、パワー ' + power + '、' + colorsOf(state, piece).join(' ') : undefined}
        aria-pressed={canPick ? selected >= 0 : undefined}
        disabled={costBlocked(id)}
        data-piece={id}
        data-facing={piece.rested ? 'rested' : 'ready'}
        draggable={actions.some((action) => action.kind !== 'activate')}
        onDragStart={(event) => {
          setPreview(undefined)
          setDragging({ at: state, id })
          event.dataTransfer.setData('text/x-nijitool-card', id)
          event.dataTransfer.effectAllowed = 'move'
        }}
        onDragEnd={() => setDragging(undefined)}
        onPointerEnter={(event) => { if (card) showPreview(id, event) }}
        onPointerLeave={() => setPreview(undefined)}
        onFocus={(event) => { if (card) showPreview(id, event) }}
        onBlur={() => setPreview(undefined)}
        onClick={() => {
          if (canPick) toggle(id)
          else if (actions.length) setMenu(activeCard === id ? undefined : { at: state, id })
          else if (card) setDetail({ at: state, id })
        }}
        className={[
          'relative min-w-0 shrink-0 rounded-md border text-left text-xs leading-tight',
          imageCard ? 'block' : 'flex items-center gap-1.5 px-1.5 py-1',
          imageCard && (piece.rested || card.type === 'channel'
            ? 'aspect-[88/63] w-[var(--battle-wide-card,calc(var(--battle-card)*1.397))]'
            : 'aspect-[63/88] w-[var(--battle-card)]'),
          imageCard && supportCard ? '[--battle-card:var(--battle-support-card)]' : '',
          hidden ? 'border-class-sol/30 bg-class-sol/10 text-text-main' : 'border-border text-text-main',
          lineColor ? COLOR_BG[lineColor] : hidden ? '' : 'bg-surface',
          position ? 'min-h-6' : '',
          lineColor ? 'justify-center text-sm' : position ? 'justify-between' : '',
          piece.rested && piece.zone !== 'field' ? 'border-b-4 border-b-text-muted/70' : '',
          (canPick || actions.length) && !costBlocked(id) ? 'outline outline-1 outline-primary ' + (lineColor ? 'hover:ring-2 hover:ring-primary' : 'hover:bg-primary/10') : '',
          costBlocked(id) ? 'opacity-50' : '',
          selected >= 0 || activeCard === id ? 'ring-2 ring-primary' : '',
        ].join(' ')}
      >
        {lineColor ? (
          <span className={'font-display font-bold ' + (lineColor === 'I' || lineColor === 'V' ? 'text-white' : 'text-black')}>{lineColor}</span>
        ) : (
          <>
            {position && <span className="font-display font-bold">{position}</span>}
            {imageCard ? <BattleCardImage key={id} card={card} piece={piece} source={imageSource} />
              : <span className="min-w-0 truncate font-bold">{hidden && position ? '裏' : name}</span>}
          </>
        )}
        {piece.zone === 'field' && power !== undefined && (
          <span aria-hidden="true" data-field-power
            className="pointer-events-none absolute bottom-0.5 left-0.5 max-w-[calc(100%-0.25rem)] break-all rounded border border-white/70 bg-primary px-1.5 py-0.5 font-bold tabular-nums text-white shadow-sm [font-size:clamp(.6875rem,7cqh,1rem)]">
            {power.toLocaleString('ja-JP')}
          </span>
        )}
        {selected >= 0 && pending?.ordered && <span className="absolute right-1 top-1 rounded bg-primary px-1 text-white">{selected + 1}</span>}
      </button>
    )
  }

  function tiles(ids: string[], crop = false) {
    return (
      <div data-cropped-hand={crop ? 'true' : undefined}
        className={'flex items-start gap-1.5 overflow-x-auto overflow-y-hidden p-0.5 '
          + (ids.length ? '[justify-content:safe_center] ' : '')
          + (crop ? 'max-h-[calc(var(--battle-card)*1.02+.25rem)]' : '')}>
        {ids.map((id) => tile(id))}
        {!ids.length && <span className="text-xs text-text-muted">空き</span>}
      </div>
    )
  }

  function playerArea(side: Side) {
    const player = state.players[side]
    const isNear = side === near
    const colorRail = (
      <div className={'row-span-4 row-start-1 flex gap-1.5 self-stretch ' + (isNear ? 'col-start-1 flex-col' : 'col-start-3 flex-col-reverse')}>
        <Area zone="deck" side={side} onDrop={onDrop} compact>
          <span className="rounded-md bg-primary px-2 py-0.5 text-xs font-bold text-white" aria-label={'山札 ' + player.zones.deck.length + '枚'}>{player.zones.deck.length}枚</span>
        </Area>
        <Area zone="line" side={side} onDrop={onDrop} dropReady={dropAvailable(side, 'line')} compact className="flex flex-1 flex-col">
          <div className="grid flex-1 grid-rows-[repeat(7,minmax(1.5rem,1fr))] gap-1">
            {player.line.map((id, index) => id ? tile(id, index + 1) : (
              <span key={index} className="flex min-h-6 items-center rounded border border-dashed border-border px-1.5 text-xs text-text-muted">
                {index + 1} 空き
              </span>
            ))}
          </div>
        </Area>
      </div>
    )
    const hand = (
      <Area key="hand" zone="hand" side={side} onDrop={onDrop} name={'手札 ' + player.zones.hand.length + '枚'} compact
        className={'grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-start [&>h3]:pt-1.5 '
          + (!isNear || side !== state.first ? '[--battle-card:var(--battle-hand-card)]' : '')}>
        {tiles(player.zones.hand, isNear && side === state.first)}
      </Area>
    )
    const rainbow = (
      <Area key="rainbow" zone="rainbow" side={side} onDrop={onDrop} name={'にじエリア ' + player.zones.rainbow.length + ' / 7'} compact
        className="flex items-center gap-2 [&>h3]:m-0 [&>h3]:shrink-0">
        <ul className="grid min-w-0 flex-1 grid-cols-7 gap-1">
          {colors.map((color) => {
            const collected = player.zones.rainbow.find((id) => state.pieces[id].color === color)
            const selectable = !!collected && !!pending?.options.some((entry) => entry.key === collected)
            const colorLabel = <span className={collected ? 'rounded bg-surface px-1' : ''}>{color}</span>
            return (
              <li key={color} aria-label={COLOR_LABEL[color] + (collected ? ' 獲得済み' : ' 未獲得')}
                className={'flex min-w-0 items-center rounded-md border border-border text-xs font-bold text-text-main '
                  + (collected ? COLOR_BG[color] : 'bg-background')}>
                {selectable ? (
                  <button type="button" aria-label={COLOR_LABEL[color]} aria-pressed={picked.includes(collected)}
                    onClick={() => toggle(collected)}
                    className="w-full rounded-md px-1.5 py-0.5 text-left outline outline-1 outline-primary aria-pressed:ring-2 aria-pressed:ring-primary">
                    {colorLabel}
                  </button>
                ) : <span className="px-1.5 py-0.5">{colorLabel}</span>}
              </li>
            )
          })}
        </ul>
      </Area>
    )
    const pile = (
      <Area zone="log" side={side} onDrop={onDrop} dropReady={dropAvailable(side, 'log')} compact
        className={'self-center ' + (isNear ? 'col-start-3 row-start-2' : 'col-start-1 row-start-3')}>
        <button type="button" aria-haspopup="dialog" aria-label={'ログを開く（' + player.zones.log.length + '枚）'}
          onClick={() => { setPreview(undefined); setLogPile({ at: state, side }) }}
          className="flex w-full items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-xs font-bold text-primary hover:bg-sky-light">
          <Layers className="size-3.5 shrink-0" aria-hidden="true" />{player.zones.log.length}枚
        </button>
      </Area>
    )
    function supportCard(zone: 'set' | 'channel' | 'stage') {
      const id = player.zones[zone][0]
      const attached = zone === 'stage' ? player.zones.stageUnder : zone === 'channel' ? player.zones.under : []
      return (
        <Area key={zone} zone={zone} side={side} onDrop={onDrop} dropReady={dropAvailable(side, zone)} compact
          name={zone === 'set' ? 'セット（裏向き）' : undefined} heading={zone === 'set' ? 'セット' : undefined}
          className="relative self-stretch">
          <div className="grid place-items-center p-px">
            {id ? tile(id) : <span aria-hidden="true" className="aspect-[63/88] w-[var(--battle-support-card)] rounded border border-dashed border-border bg-background" />}
          </div>
          {attached.length > 0 && (
            <div role="region" aria-label={zone === 'stage' ? 'ステージの下' : 'チャンネルの下'} className="absolute right-1 top-1">
              <details className="relative">
                <summary className="cursor-pointer rounded border border-border bg-surface px-1 text-[10px] font-bold text-primary">下に{attached.length}枚</summary>
                <div className="absolute right-0 top-full z-10 mt-1 w-max max-w-[min(24rem,70vw)] rounded-lg border border-border bg-surface p-1 shadow-md">
                  {tiles(attached)}
                </div>
              </details>
            </div>
          )}
        </Area>
      )
    }
    const support = (
      <div className={'col-start-2 grid min-w-0 grid-cols-[var(--battle-slot)_var(--battle-channel-slot)_var(--battle-slot)] justify-center gap-1.5 ' + (isNear ? 'row-start-2' : 'row-start-3')}>
        {(isNear ? ['set', 'channel', 'stage'] as const : ['stage', 'channel', 'set'] as const).map(supportCard)}
      </div>
    )
    const field = (
      <Area key="field" zone="field" side={side} onDrop={onDrop} dropReady={dropAvailable(side, 'field')} name={'フィールド ' + player.zones.field.length + ' / 5'}
        className="flex h-full flex-col">
        <div className={'flex min-h-[calc(var(--battle-card)*1.397+.5rem)] flex-1 '
          + (isNear ? 'pr-[calc(var(--battle-rail)+.375rem)]' : 'pl-[calc(var(--battle-rail)+.375rem)]')}>
          <div data-field-cards className="flex min-w-0 flex-1 justify-center gap-2 [container-type:size]">
            {Array.from({ length: 5 }, (_, index) => {
              const id = player.zones.field[index]
              const oppositeId = state.players[other(side)].zones.field[index]
              const wide = (id && state.pieces[id].rested) || (oppositeId && state.pieces[oppositeId].rested)
              const highlighted = !!id && highlight?.at === state && highlight.id === id
              return <div key={id ?? index} data-field-slot={index + 1} data-target-highlight={highlighted || undefined}
                className={'grid min-w-0 shrink-0 place-items-center [--battle-wide-card:min(calc(var(--field-card-height,100cqh)-.25rem),calc((100cqw-2rem)/5))] [--battle-card:calc(var(--battle-wide-card)*63/88)] '
                  + (highlighted ? '[&>button]:ring-4 [&>button]:ring-secondary [&>button]:ring-offset-2 ' : '')
                  + (wide ? 'basis-[var(--battle-wide-card)]' : 'basis-[var(--battle-card)]')}>
                {id ? tile(id) : <span aria-hidden="true" data-empty-field-slot className="aspect-[63/88] w-[var(--battle-card)] rounded-lg border border-dashed border-border bg-background" />}
              </div>
            })}
          </div>
        </div>
      </Area>
    )
    return (
      <section aria-label={(isNear ? '手前 ' : '奥 ') + player.name} data-side={side} data-battle-turn={side === state.turn}
        className={'flex min-w-0 flex-col rounded-xl border border-border bg-background p-1.5 shadow-sm' + (fillHeight ? ' flex-1' : '')}>
        <header className="mb-1 flex items-center justify-between gap-2 text-sm">
          <h2 className="truncate font-bold">{player.name} <span className="text-xs font-medium text-text-muted">{side === state.first ? '先攻' : '後攻'}</span></h2>
          <span className={'shrink-0 rounded-md px-2 py-1 text-xs font-bold ' + (side === near ? 'bg-primary text-white' : 'bg-surface text-text-muted')}>
            {side === near ? '手前' : '奥'}{side === state.turn ? '・手番' : ''}
          </span>
        </header>
        <div className={'grid flex-1 items-start grid-cols-[var(--battle-rail)_minmax(0,1fr)_var(--battle-rail)] gap-1.5 ' + (isNear
          ? 'grid-rows-[minmax(min-content,1fr)_auto_auto_auto]'
          : 'grid-rows-[auto_auto_auto_minmax(min-content,1fr)]')}>
          {colorRail}
          {pile}
          {support}
          <div className={'col-span-2 min-w-0 self-stretch ' + (isNear ? 'col-start-2 row-start-1' : 'col-start-1 row-start-4')}>{field}</div>
          <div className={'col-span-2 min-w-0 ' + (isNear ? 'col-start-2 row-start-3' : 'col-start-1 row-start-2')}>{rainbow}</div>
          <div className={'col-span-2 min-w-0 ' + (isNear ? 'col-start-2 row-start-4' : 'col-start-1 row-start-1')}>{hand}</div>
        </div>
      </section>
    )
  }

  const choices = pending && (
    <BattleChoices state={state} pending={pending} viewed={viewed} picked={picked} central={!!centerChoice} source={imageSource}
      onPreview={showPreview} onClearPreview={() => setPreview(undefined)}
      onHighlight={(id) => setHighlight(id ? { at: state, id } : undefined)}
      onPick={toggle} costBlocked={costBlocked} onConfirm={(values) => onCommand({ kind: 'answer', values })}
      onReset={() => setDraft({ at: state, values: [] })}
      onReview={() => { setPreview(undefined); setReviewing(state) }} />
  )

  return (
    <div className={'grid items-start gap-2 text-text-main [--battle-card:clamp(2.75rem,min(7vh,calc(10vh-2.5rem)),7rem)] [--battle-hand-card:clamp(2.5rem,min(6.1vh,calc(9.8vh-2.55rem)),6rem)] [--battle-support-card:clamp(2.5rem,min(5.5vh,calc(8vh-1.75rem)),5.5rem)] [--battle-rail:clamp(5.5rem,7vw,7.5rem)] [--battle-slot:calc(var(--battle-support-card)*1.397+1.25rem)] [--battle-channel-slot:calc(var(--battle-card)*1.397+1.25rem)] lg:grid-cols-[clamp(9rem,12vw,16rem)_minmax(0,1fr)_clamp(12rem,14vw,19rem)]' + (fillHeight ? ' flex-1' : '')}>
      <BattleLog state={state} source={imageSource}
        onPreview={(id, anchor) => setPreview({ at: state, id, anchor })} onClearPreview={() => setPreview(undefined)} />
      <main ref={boardRef} aria-label="対戦盤面" data-battle-board className="relative flex min-w-0 flex-col gap-2 self-stretch">
        {state.winner && <div role="status" data-battle-result className="rounded-lg border border-primary bg-primary/10 p-3">
          <p className="text-xl font-bold">{state.winner.side === state.first ? '先攻' : '後攻'} · {state.players[state.winner.side].name}の勝利</p>
        </div>}
        {state.error && <p role="alert" className="rounded-lg bg-surface p-3">{state.error}</p>}
        {playerArea(far)}
        <header data-battle-phase className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5">
          <div>
            <p key={state.number + '-' + state.turn} aria-live="polite" className="turn-label text-xs font-bold text-primary">{state.number ? 'ターン ' + state.number + ' · 手番 ' + state.players[state.turn].name : '対戦準備'}</p>
            <h2 className="flex items-center gap-1.5 text-sm font-bold"><Swords className="size-4 text-primary" />{phases[state.phase]}</h2>
          </div>
          <ol aria-label="フェイズの流れ" className="flex flex-wrap gap-1">
            {(['start', 'main', 'action', 'set', 'end'] as const).map((phase) => (
              <li key={phase} aria-current={state.phase === phase ? 'step' : undefined}
                className={'rounded px-1.5 py-1 text-[10px] font-bold ' + (state.phase === phase ? 'bg-primary text-white' : 'bg-background text-text-muted')}>
                {phases[phase].replace('フェイズ', '')}
              </li>
            ))}
          </ol>
          {centerChoice && reviewing === state && <button type="button" onClick={() => setReviewing(undefined)}
            className="rounded-md border border-primary px-2 py-1 text-xs font-bold text-primary">選択画面に戻る</button>}
        </header>
        {playerArea(near)}
        {centerChoice && reviewing !== state && (
          <div className="pointer-events-none absolute inset-0 z-20 m-0 flex items-center justify-center p-3">
            <div className="pointer-events-auto w-full max-w-2xl">{choices}</div>
          </div>
        )}
      </main>

      <aside aria-label="進行案内" data-battle-guide className="sticky top-2 max-h-[calc(100vh-6rem)] min-w-0 space-y-2.5 overflow-auto">
        <section className="space-y-2 rounded-xl border border-border bg-surface p-3">
          <h2 className="text-sm font-bold">進行案内</h2>
          <div aria-live="polite">
            {pending ? <>
              <p className="text-xs font-bold text-primary">操作する側 · {state.players[pending.side].name}</p>
              {centerChoice && <p className="mt-1 text-sm">{pending.prompt}</p>}
            </> : !state.winner && <p className="text-sm">
              {state.practice ? '練習用の効果処理が完了しました。' : state.players[state.turn].name + 'の' + phases[state.phase] + 'です。'}
            </p>}
          </div>
          {effectCard && activeJob && <div className="rounded-md bg-sky-light p-2 text-xs">
            <h3 className="font-bold">{effectCard.name}</h3>
            <p className="font-semibold text-primary">{activeJob.effect.label}</p>
            {effectCard.text && <p className="mt-1 whitespace-pre-line leading-relaxed">{effectCard.text}</p>}
          </div>}
          {!state.practice && !state.winner && toPhase && (
            <button type="button" disabled={!!pending || !!state.error} onClick={() => onCommand({ kind: 'endPhase' })}
              data-testid="battle-next-phase"
              className="w-full rounded-md bg-primary px-2 py-1.5 text-sm font-bold text-white disabled:opacity-40">{phases[toPhase]}へ</button>
          )}
          <button type="button" disabled={!session.history.length} onClick={() => onCommand({ kind: 'undo' })}
            className="flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-sm font-bold disabled:opacity-40"><RotateCcw className="size-4" />一手戻る</button>
          {!!session.future?.length && <button type="button" className="rounded-md border border-border px-2 py-1 text-sm" onClick={() => onCommand({ kind: 'redo' })}>やり直す</button>}
          {dragSource && <p className="text-xs text-primary" role="status">強調されたエリアにカードを置いてください。</p>}
        </section>
        {!centerChoice && choices}
        {activeCard && !pending && (
          <section className="space-y-2 rounded-xl border border-primary bg-surface p-3" aria-label="カードの行動">
            <h2 className="font-bold">{labelOf(state, state.pieces[activeCard])}</h2>
            {cardActions(state, activeCard).map((action) => <button type="button" key={action.effect ?? action.kind} onClick={() => onCommand({ kind: 'action', action })}
              className="block w-full rounded-md bg-primary px-3 py-2 text-left text-sm font-bold text-white">{action.label}</button>)}
            <button type="button" className="text-sm text-primary underline" onClick={() => setDetail({ at: state, id: activeCard })}>カード詳細</button>
          </section>
        )}
        {inspectedCard && <section className="rounded-xl border border-border bg-surface p-3" aria-label="カード詳細">
          <div className="flex items-center justify-between gap-2"><h2 className="font-bold">{inspectedCard.name}</h2>
            <button type="button" onClick={() => setDetail(undefined)} className="text-sm text-primary">閉じる</button></div>
          <p className="whitespace-pre-line text-sm">{inspectedCard.text || '効果テキストなし'}</p>
        </section>}
      </aside>
      {preview && previewed && previewCard && <BattleCardPreview card={previewCard} piece={previewed} source={imageSource} anchor={preview.anchor} />}
      {logPile?.at === state && <BattleLogPileDialog state={state} side={logPile.side} source={imageSource} onClose={() => setLogPile(undefined)} />}
    </div>
  )
}

