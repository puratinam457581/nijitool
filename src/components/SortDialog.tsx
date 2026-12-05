// CONTENTS.md 5-05 ダイアログ：並べ替え
import { useState } from 'react'
import { SORT_CRITERION_LABEL, type SortCriterion, type SortOption } from '../lib/sort'
import { Dialog } from './Dialog'
import { OptionButton } from './OptionButton'
import { Segmented } from './Segmented'

const CRITERIA: SortCriterion[] = ['cardNumber', 'level', 'power', 'name', 'color', 'class', 'rarity', 'ownedCount']

interface SortDialogProps {
  value: SortOption
  onApply: (option: SortOption) => void
  onClose: () => void
}

export function SortDialog({ value, onApply, onClose }: SortDialogProps) {
  const [draft, setDraft] = useState<SortOption>(value)

  return (
    <Dialog ariaLabel="並べ替え" onClose={onClose} maxWidthPx={560}>
      <div className="flex flex-col gap-6 p-6">
        <h2 className="text-lg font-bold text-text-main">並べ替え</h2>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-muted">第1基準</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CRITERIA.map((criterion) => (
              <OptionButton
                key={criterion}
                label={SORT_CRITERION_LABEL[criterion]}
                selected={draft.primary === criterion}
                onClick={() => setDraft((prev) => ({ ...prev, primary: criterion }))}
              />
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-muted">向き</h3>
          <Segmented
            value={draft.direction}
            options={[
              { value: 'asc', label: '昇順' },
              { value: 'desc', label: '降順' },
            ]}
            onChange={(direction) => setDraft((prev) => ({ ...prev, direction }))}
          />
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-text-muted">第2基準</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <OptionButton
              label="なし"
              selected={draft.secondary === 'none'}
              onClick={() => setDraft((prev) => ({ ...prev, secondary: 'none' }))}
            />
            {CRITERIA.map((criterion) => (
              <OptionButton
                key={criterion}
                label={SORT_CRITERION_LABEL[criterion]}
                selected={draft.secondary === criterion}
                onClick={() => setDraft((prev) => ({ ...prev, secondary: criterion }))}
              />
            ))}
          </div>
        </section>

        <button
          type="button"
          onClick={() => onApply(draft)}
          className="h-11 w-full rounded-full bg-primary font-bold text-white transition hover:-translate-y-px hover:brightness-110"
        >
          並べ替える
        </button>
      </div>
    </Dialog>
  )
}
