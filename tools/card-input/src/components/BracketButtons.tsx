// 効果テキスト欄の横に並べる、【】の決まった表記を挿入するボタン
import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import { ColorButtons } from './ColorButtons.tsx'
import type { BracketTemplate, Color } from '../types'

function insertAtCursor(textarea: HTMLTextAreaElement | null, text: string, insertion: string): { text: string; cursor: number } {
  const start = textarea?.selectionStart ?? text.length
  const end = textarea?.selectionEnd ?? text.length
  const next = text.slice(0, start) + insertion + text.slice(end)
  return { text: next, cursor: start + insertion.length }
}

export function BracketButtons({
  templates,
  textareaRef,
  text,
  onChange,
  onAddTemplate,
  onRemoveTemplate,
}: {
  templates: BracketTemplate[]
  textareaRef: RefObject<HTMLTextAreaElement | null>
  text: string
  onChange: (next: string) => void
  onAddTemplate: (label: string, kind: 'fixed' | 'trigger') => void
  onRemoveTemplate: (label: string) => void
}) {
  const [triggerColors, setTriggerColors] = useState<Color[]>([])
  const [showTrigger, setShowTrigger] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const newLabelRef = useRef<HTMLInputElement>(null)

  function insert(insertion: string) {
    const result = insertAtCursor(textareaRef.current, text, insertion)
    onChange(result.text)
    requestAnimationFrame(() => {
      textareaRef.current?.setSelectionRange(result.cursor, result.cursor)
      textareaRef.current?.focus()
    })
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {templates.map((template) => (
        <div key={template.label} className="flex items-center gap-0.5">
          {template.kind === 'fixed' ? (
            <button
              type="button"
              onClick={() => insert(`【${template.label}】`)}
              className="rounded border border-gray-300 bg-gray-50 px-2 py-1 text-xs"
            >
              【{template.label}】
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowTrigger((v) => !v)}
              className="rounded border border-gray-300 bg-gray-50 px-2 py-1 text-xs"
            >
              【{template.label}:色】
            </button>
          )}
          <button
            type="button"
            onClick={() => onRemoveTemplate(template.label)}
            title={`「${template.label}」を候補から削除`}
            className="rounded border border-gray-200 px-1 text-xs text-gray-400 hover:border-red-300 hover:text-red-600"
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => setShowAdd((v) => !v)} className="rounded border border-dashed border-gray-400 px-2 py-1 text-xs text-gray-600">
        ＋テンプレート追加
      </button>

      {showTrigger && (
        <div className="flex w-full items-center gap-2 rounded border border-gray-200 bg-gray-50 p-2">
          <ColorButtons value={triggerColors} onChange={setTriggerColors} />
          <button
            type="button"
            disabled={triggerColors.length === 0}
            onClick={() => {
              insert(`【トリガー:${triggerColors.join('/')}】`)
              setTriggerColors([])
              setShowTrigger(false)
            }}
            className="rounded bg-indigo-600 px-3 py-1 text-sm text-white disabled:opacity-40"
          >
            挿入
          </button>
        </div>
      )}

      {showAdd && (
        <div className="flex w-full items-center gap-2 rounded border border-gray-200 bg-gray-50 p-2">
          <input
            ref={newLabelRef}
            autoFocus
            placeholder="例: カウンター成功時"
            className="rounded border border-gray-300 px-2 py-1 text-sm"
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              const label = newLabelRef.current?.value.trim()
              if (label) {
                onAddTemplate(label, 'fixed')
                if (newLabelRef.current) newLabelRef.current.value = ''
              }
              setShowAdd(false)
            }}
          />
          <button
            type="button"
            onClick={() => {
              const label = newLabelRef.current?.value.trim()
              if (label) {
                onAddTemplate(label, 'fixed')
                if (newLabelRef.current) newLabelRef.current.value = ''
              }
              setShowAdd(false)
            }}
            className="rounded bg-indigo-600 px-3 py-1 text-sm text-white"
          >
            追加
          </button>
        </div>
      )}
    </div>
  )
}
