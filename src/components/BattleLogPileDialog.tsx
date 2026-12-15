import { useId, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { cardFor, isPublic, type BattleState, type Side } from '../lib/battle/state'
import { BattleCardImage, BattleCardPreview, type BattleImageSource } from './BattleCardImage'

export function BattleLogPileDialog({ state, side, source, onClose }: {
  state: BattleState
  side: Side
  source: BattleImageSource
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const player = state.players[side]
  const cards = [...player.zones.log].reverse().flatMap((id) => {
    const piece = state.pieces[id]
    const card = isPublic(piece) && cardFor(state, piece)
    return card ? [{ id, piece, card }] : []
  })
  const [hovered, setHovered] = useState<{ id: string; anchor: HTMLElement }>()
  const preview = cards.find(({ id }) => id === hovered?.id)

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  function close() {
    dialog.current?.close()
    onClose()
  }

  return (
    <dialog ref={dialog} aria-labelledby={heading}
      onCancel={(event) => { event.preventDefault(); close() }}
      onClick={(event) => { if (event.target === event.currentTarget) close() }}
      className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-5xl overflow-hidden rounded-xl border border-border bg-surface p-0 text-text-main shadow-2xl backdrop:bg-primary/55">
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-sky-light px-4 py-3">
          <h2 id={heading} className="font-bold text-primary">{player.name}のログ <span className="ml-1 text-sm font-medium text-text-muted">{cards.length}枚</span></h2>
          <button type="button" onClick={close} aria-label="閉じる"
            className="rounded-lg border border-border bg-surface p-2 text-primary hover:bg-background">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto" onScroll={() => setHovered(undefined)}>
          {cards.length ? (
            <ul aria-label="ログのカード" className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] content-start gap-3 p-4">
              {cards.map(({ id, card, piece }) => (
                <li key={id} className="min-w-0">
                  <button type="button"
                    onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered({ id, anchor: event.currentTarget }) }}
                    onPointerLeave={() => setHovered(undefined)}
                    onFocus={(event) => setHovered({ id, anchor: event.currentTarget })}
                    onBlur={() => setHovered(undefined)}
                    onClick={(event) => setHovered({ id, anchor: event.currentTarget })}
                    aria-label={card.name + ' ' + card.id}
                    className="block w-full rounded-lg border border-border bg-background p-1 hover:border-secondary focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary">
                    <span data-log-card-image className="relative block aspect-[63/88] rounded-md bg-surface">
                      <BattleCardImage card={card} piece={piece} source={source} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="p-4 text-sm text-text-muted">ログにカードはありません。</p>}
        </div>
      </div>
      {hovered && preview && dialog.current && <BattleCardPreview card={preview.card} piece={preview.piece}
        source={source} anchor={hovered.anchor} portalTarget={dialog.current} />}
    </dialog>
  )
}
