import type { Limited, LiverCandidate } from '../types'

export function LimitedEditor({
  value,
  onChange,
  liverCandidates,
  tagCandidates,
}: {
  value: Limited | null
  onChange: (next: Limited | null) => void
  liverCandidates: LiverCandidate[]
  tagCandidates: string[]
}) {
  const kind = value?.kind ?? 'none'

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={kind}
        onChange={(e) => {
          const next = e.target.value
          if (next === 'none') onChange(null)
          else onChange({ kind: next as 'name' | 'tag' | 'selfTag', value: '' })
        }}
        className="rounded border border-gray-300 px-2 py-1 text-sm"
      >
        <option value="none">なし</option>
        <option value="name">名前</option>
        <option value="tag">タグ</option>
        <option value="selfTag">同じ#（自分のタグのどれか）</option>
      </select>
      {value && value.kind !== 'selfTag' && (
        <>
          <input
            list="limited-value-candidates"
            value={value.value}
            onChange={(e) => onChange({ kind: value.kind, value: e.target.value })}
            placeholder={value.kind === 'name' ? 'ライバー名' : 'タグ名'}
            className="rounded border border-gray-300 px-2 py-1 text-sm"
          />
          <datalist id="limited-value-candidates">
            {(value.kind === 'name' ? liverCandidates.map((l) => l.name) : tagCandidates).map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </>
      )}
      {value?.kind === 'selfTag' && (
        <span className="text-xs text-gray-500">（実物の「限定:同じ#」。暫定仕様：自分のタグ欄のどれか1つがチャンネルと共通すればOK）</span>
      )}
    </div>
  )
}
