// 選択の切替（セグメント）。DESIGN.md 5-1「選択の切替」
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="inline-flex shrink-0 rounded-full bg-sky-light p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-bold transition-colors sm:px-3 ${
            value === option.value ? 'bg-surface text-primary shadow-sm' : 'text-text-muted'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
