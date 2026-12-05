// CONTENTS.md 5-07 要素09 ルールチェック（DESIGN.md「ルールチェック」）
import { useState } from 'react'
import type { Violation } from '../lib/ruleCheck'

interface RuleCheckPanelProps {
  violations: Violation[]
  onHighlightCards: (cardIds: string[]) => void
}

export function RuleCheckPanel({ violations, onHighlightCards }: RuleCheckPanelProps) {
  const [open, setOpen] = useState(false)

  if (violations.length === 0) {
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-success px-3 py-1 text-xs font-bold text-white">
        ✓ ルールOK
      </span>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1 rounded-full bg-warning px-3 py-1 text-xs font-bold text-white"
      >
        ! 違反 {violations.length}件
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-1 rounded-md bg-warning/10 p-3 text-sm">
          {violations.map((violation, index) => (
            <button
              key={`${violation.code}-${index}`}
              type="button"
              onClick={() => onHighlightCards(violation.cardIds)}
              disabled={violation.cardIds.length === 0}
              className="flex items-start gap-2 text-left text-text-main enabled:hover:underline disabled:cursor-default"
            >
              <span aria-hidden="true">⚠</span>
              {violation.message}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
