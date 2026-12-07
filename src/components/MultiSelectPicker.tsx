// 絞り込みの「#タグ」「収録商品」「キーワード能力」で使う、検索付きの複数選択ピッカー（2026-12-07）。
// 項目数がこれからかなり増える見込みのため、全部をその場に並べる代わりに、
// 閉じた状態のボタン（ドロップダウン風）→押すと検索欄＋一覧の小窓を開く、という2段階にした
// （参考にしたウェブツールの「タグを選択」ポップアップに合わせた配置）
import { useMemo, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import type { FilterOption } from '../lib/filter'
import { normalizeForSearch } from '../lib/search'
import { Dialog } from './Dialog'

interface MultiSelectPickerProps {
  title: string
  searchPlaceholder: string
  options: FilterOption[]
  selected: string[]
  onChange: (selected: string[]) => void
}

export function MultiSelectPicker({ title, searchPlaceholder, options, selected, onChange }: MultiSelectPickerProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex h-11 w-full items-center justify-between rounded-md border border-border bg-surface px-3 text-left text-sm font-bold text-text-main hover:border-secondary"
      >
        <span className={selected.length === 0 ? 'text-text-muted' : 'text-text-main'}>
          {selected.length === 0 ? '選択…' : `${selected.length}件選択中`}
        </span>
        <ChevronDown className="size-4 shrink-0 text-text-muted" />
      </button>

      {isOpen && (
        <PickerDialog
          title={title}
          searchPlaceholder={searchPlaceholder}
          options={options}
          initialSelected={selected}
          onConfirm={(next) => {
            onChange(next)
            setIsOpen(false)
          }}
          onCancel={() => setIsOpen(false)}
        />
      )}
    </>
  )
}

function PickerDialog({
  title,
  searchPlaceholder,
  options,
  initialSelected,
  onConfirm,
  onCancel,
}: {
  title: string
  searchPlaceholder: string
  options: FilterOption[]
  initialSelected: string[]
  onConfirm: (selected: string[]) => void
  onCancel: () => void
}) {
  const [keyword, setKeyword] = useState('')
  const [draft, setDraft] = useState<string[]>(initialSelected)

  const visibleOptions = useMemo(() => {
    const needle = normalizeForSearch(keyword.trim())
    if (!needle) return options
    return options.filter((option) => normalizeForSearch(option.label).includes(needle))
  }, [options, keyword])

  function toggle(value: string) {
    setDraft((prev) => (prev.includes(value) ? prev.filter((entry) => entry !== value) : [...prev, value]))
  }

  return (
    <Dialog ariaLabel={title} onClose={onCancel} maxWidthPx={480}>
      <div className="flex flex-col gap-4 p-6">
        <h2 className="text-lg font-bold text-text-main">{title}</h2>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={searchPlaceholder}
            className="h-11 w-full rounded-md border border-border bg-surface pl-9 pr-3 text-sm text-text-main outline-none focus:border-secondary focus:ring-[3px] focus:ring-secondary/20"
          />
        </div>

        <div className="flex max-h-[45vh] flex-col gap-1 overflow-y-auto">
          {visibleOptions.length === 0 && (
            <p className="py-6 text-center text-sm text-text-muted">条件に合う項目がありません</p>
          )}
          {visibleOptions.map((option) => {
            const isSelected = draft.includes(option.value)
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => toggle(option.value)}
                className={`flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left text-sm font-bold transition-colors ${
                  isSelected ? 'bg-primary text-white' : 'text-text-main hover:bg-sky-light'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  {isSelected && <Check className="size-4 shrink-0" />}
                  <span className="truncate">{option.label}</span>
                </span>
                <span className={`shrink-0 text-xs font-normal ${isSelected ? 'text-white/80' : 'text-text-muted'}`}>
                  {option.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-text-muted">{draft.length === 0 ? '項目を選んでください' : `${draft.length}件選択中`}</p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-10 rounded-full border border-border px-4 text-sm font-bold text-text-main hover:border-secondary"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={() => onConfirm(draft)}
              className="h-10 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110"
            >
              選択
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
