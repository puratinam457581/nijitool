// タグ・関わるライバーなど「候補から選ぶ／その場で追加できる」複数値の入力欄
import { useState } from 'react'

export function ChipListField({
  value,
  onChange,
  candidates,
  onAddCandidate,
  unknownValues,
  placeholder,
  listId,
  readOnly,
}: {
  value: string[]
  onChange: (next: string[]) => void
  candidates: string[]
  onAddCandidate?: (value: string) => void
  unknownValues?: Set<string>
  placeholder?: string
  listId: string
  readOnly?: boolean
}) {
  const [input, setInput] = useState('')

  function commit() {
    const text = input.trim()
    if (!text) return
    if (!value.includes(text)) {
      onChange([...value, text])
      if (!candidates.includes(text)) onAddCandidate?.(text)
    }
    setInput('')
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">
        {value.length === 0 && readOnly && <span className="text-sm text-gray-400">(名前を入力すると自動で入ります)</span>}
        {value.map((item) => (
          <span
            key={item}
            className={
              'flex items-center gap-1 rounded-full border px-3 py-1 text-sm ' +
              (unknownValues?.has(item) ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-gray-300 bg-gray-50')
            }
          >
            {item}
            {!readOnly && (
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== item))}
                className="text-gray-400 hover:text-gray-700"
                aria-label={`${item}を削除`}
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      {!readOnly && (
        <div className="flex gap-2">
          <input
            list={listId}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
              }
            }}
            placeholder={placeholder}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
          />
          <datalist id={listId}>
            {candidates.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <button type="button" onClick={commit} className="shrink-0 rounded border border-gray-300 px-3 py-1 text-sm">
            追加
          </button>
        </div>
      )}
    </div>
  )
}
