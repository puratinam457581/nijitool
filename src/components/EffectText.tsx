// 効果テキストの【】をラベル風に見せる（DESIGN.md 5-2「効果テキストの【】」）。
// 本文中の「#タグ名」は、タグの一覧があればタグ欄と同じボタンにして、押すとそのタグで検索できる（DESIGN.md 5-2「効果テキスト中の#タグ」）
import { parseEffectText, splitHashtags } from '../lib/effectText'
import { ColorDots } from './ColorDots'

const CATEGORY_CLASS: Record<string, string> = {
  timing: 'bg-primary text-white',
  condition: 'border border-primary bg-surface text-primary',
  keyword: 'bg-sky-light text-primary',
  trigger: 'border border-border bg-surface text-primary',
}

interface EffectTextProps {
  text: string
  /** 実在するタグ名の一覧。渡すと本文中の「#タグ名」をボタンにする。省略時はそのままの文章で表示する */
  knownTags?: Set<string>
  onTagClick?: (tag: string) => void
}

export function EffectText({ text, knownTags, onTagClick }: EffectTextProps) {
  const segments = parseEffectText(text)

  return (
    <p className="whitespace-pre-line text-[0.9375rem] leading-[1.8] text-text-main">
      {segments.map((segment, index) =>
        segment.kind === 'text' ? (
          <TextWithHashtags key={index} value={segment.value} knownTags={knownTags} onTagClick={onTagClick} />
        ) : (
          <span
            key={index}
            className={`mx-0.5 inline-flex h-[1.4em] items-center gap-1 rounded-[3px] px-1.5 align-middle text-sm font-bold ${CATEGORY_CLASS[segment.category]}`}
          >
            {segment.label}
            {segment.category === 'trigger' && segment.colors && <ColorDots colors={segment.colors} />}
          </span>
        ),
      )}
    </p>
  )
}

function TextWithHashtags({
  value,
  knownTags,
  onTagClick,
}: {
  value: string
  knownTags?: Set<string>
  onTagClick?: (tag: string) => void
}) {
  if (!knownTags || knownTags.size === 0) return <span>{value}</span>

  const parts = splitHashtags(value, knownTags)
  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'text' ? (
          <span key={index}>{part.value}</span>
        ) : (
          <button
            key={index}
            type="button"
            onClick={() => onTagClick?.(part.tag)}
            className="mx-0.5 inline-flex items-center rounded-full border border-secondary px-1.5 align-middle text-[0.85em] font-bold text-secondary hover:bg-sky-light"
          >
            #{part.tag}
          </button>
        ),
      )}
    </>
  )
}
