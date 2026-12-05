// 効果テキストの【】をラベル風に見せる（DESIGN.md 5-2「効果テキストの【】」）
import { parseEffectText } from '../lib/effectText'
import { ColorDots } from './ColorDots'

const CATEGORY_CLASS: Record<string, string> = {
  timing: 'bg-primary text-white',
  condition: 'border border-primary bg-surface text-primary',
  keyword: 'bg-sky-light text-primary',
  trigger: 'border border-border bg-surface text-primary',
}

export function EffectText({ text }: { text: string }) {
  const segments = parseEffectText(text)

  return (
    <p className="whitespace-pre-line text-[0.9375rem] leading-[1.8] text-text-main">
      {segments.map((segment, index) =>
        segment.kind === 'text' ? (
          <span key={index}>{segment.value}</span>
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
