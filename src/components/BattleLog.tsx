import { useLayoutEffect, useRef, useState } from 'react'
import { cardFor, type BattleState } from '../lib/battle/state'
import { BattleCardImage, type BattleImageSource } from './BattleCardImage'

export function BattleLog({ state, source, onPreview, onClearPreview }: {
  state: BattleState
  source: BattleImageSource
  onPreview: (id: string, anchor: HTMLElement) => void
  onClearPreview: () => void
}) {
  const [follow, setFollow] = useState(true)
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (follow && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [follow, state.log.length])

  const groups = [{ index: 0, kind: 'phase', title: '対戦準備' }, ...state.logSections]
  return (
    <section aria-label="対戦ログ" data-battle-log className="sticky top-2 min-w-0 self-start rounded-xl border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-1 border-b border-border p-2.5">
        <h2 className="text-sm font-bold">対戦ログ</h2>
        <button type="button" aria-pressed={follow} onClick={() => setFollow(!follow)}
          className="rounded-md border border-border px-1.5 py-1 text-[11px] font-semibold hover:bg-sky-light">
          自動スクロール {follow ? 'ON' : 'OFF'}
        </button>
      </header>
      <div ref={scroll} className="max-h-[calc(100vh-13rem)] min-h-32 overflow-auto p-2.5">
        {groups.map((group, index) => {
          const messages = state.log.slice(group.index, groups[index + 1]?.index)
          if (!messages.length && group.kind === 'phase') return null
          return (
            <div key={index} className={'mb-2 rounded-md ' + (group.kind === 'phase' ? 'bg-sky-light' : 'border border-border')}>
              <h3 className="break-words px-2 py-1.5 text-xs font-bold text-primary">{group.title}</h3>
              <ol className="break-words px-2 pb-1 text-xs leading-relaxed text-text-muted">
                {messages.map((message, order) => message === group.title ? null : (
                  <li key={order} className="border-t border-border/50 py-1">
                    {message}
                    {!!state.logCards?.[group.index + order]?.length && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {state.logCards[group.index + order].map((id) => {
                          const piece = state.pieces[id]
                          const card = cardFor(state, piece)
                          if (!card) return null
                          return <button type="button" key={id} aria-label={card.name + ' ' + card.id + 'を拡大'} title={card.name + ' ' + card.id}
                            className="relative aspect-[63/88] w-9 rounded border border-border bg-background"
                            onClick={(event) => onPreview(id, event.currentTarget)}
                            onFocus={(event) => onPreview(id, event.currentTarget)} onBlur={onClearPreview}
                            onKeyDown={(event) => { if (event.key === 'Escape') onClearPreview() }}>
                            <BattleCardImage card={card} piece={{ ...piece, rested: false }} source={source} />
                          </button>
                        })}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )
        })}
      </div>
    </section>
  )
}

