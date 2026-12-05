// CONTENTS.md 5-07 要素10 分析。折りたたみ、初期は閉じる
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { COLOR_LABEL } from '../lib/cardLabels'
import { colorDistribution, levelDistribution, unreachableTriggerColors } from '../lib/deckAnalysis'
import type { Card, Color } from '../types/card'
import type { DeckCardEntry } from '../types/deck'

const COLOR_CLASS: Record<Color, string> = {
  R: 'bg-nj-r',
  O: 'bg-nj-o',
  Y: 'bg-nj-y',
  G: 'bg-nj-g',
  B: 'bg-nj-b',
  I: 'bg-nj-i',
  V: 'bg-nj-v',
}

interface AnalysisPanelProps {
  cards: DeckCardEntry[]
  cardsById: Map<string, Card>
  channel: Card | null
}

export function AnalysisPanel({ cards, cardsById, channel }: AnalysisPanelProps) {
  const [isOpen, setIsOpen] = useState(false)

  const levels = levelDistribution(cards, cardsById)
  const colors = colorDistribution(cards, cardsById)
  const warningColors = unreachableTriggerColors(channel, colors)
  const maxLevelCount = Math.max(1, ...levels.map((l) => l.count))
  const maxColorCount = Math.max(1, ...colors.map((c) => c.count))

  return (
    <div className="rounded-md border border-border">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-bold text-text-main"
      >
        分析
        {isOpen ? <ChevronUp className="size-4 text-text-muted" /> : <ChevronDown className="size-4 text-text-muted" />}
      </button>

      {isOpen && (
        <div className="flex flex-col gap-4 border-t border-border px-3 py-3">
          <div>
            <h4 className="mb-2 text-xs font-bold text-text-muted">Lv分布</h4>
            <div className="flex items-end gap-1.5">
              {levels.map(({ level, count }) => (
                <div key={level} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-16 w-full items-end">
                    <div
                      className="w-full rounded-sm bg-secondary"
                      style={{ height: count === 0 ? '2px' : `${(count / maxLevelCount) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-text-muted">Lv{level}</span>
                  <span className="font-display text-xs font-bold tabular-nums text-text-main">{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-bold text-text-muted">色分布</h4>
            <div className="flex items-end gap-2">
              {colors.map(({ color, count }) => {
                const isTriggerColor = channel?.triggerColors.includes(color) ?? false
                const isUnreachable = warningColors.includes(color)
                return (
                  <div key={color} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-16 w-full items-end">
                      <div
                        className={`w-full rounded-sm ${COLOR_CLASS[color]}`}
                        style={{ height: count === 0 ? '2px' : `${(count / maxColorCount) * 100}%` }}
                      />
                    </div>
                    <span
                      title={COLOR_LABEL[color]}
                      className={`size-4 rounded-full ${COLOR_CLASS[color]} ${
                        isTriggerColor ? 'ring-2 ring-offset-1 ring-primary' : ''
                      } ${color === 'Y' ? 'border border-nj-y-border' : ''}`}
                    />
                    <span
                      className={`font-display text-xs font-bold tabular-nums ${isUnreachable ? 'text-error' : 'text-text-main'}`}
                    >
                      {count}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {warningColors.length > 0 && (
            <p className="text-xs font-bold text-error">
              ! 当てられない色があります：{warningColors.map((color) => COLOR_LABEL[color]).join('・')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
