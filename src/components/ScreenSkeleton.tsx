import type { ReactNode } from 'react'

export function ScreenSkeleton({ children }: { children?: ReactNode }) {
  return <div className="skeleton" role="status">
    <div aria-hidden="true">
      <i/><i/>
      <div>{Array.from({ length: 18 }, (_, i) => <i key={i}/>)}</div>
    </div>
    {children ?? <span className="sr-only">読み込み中…</span>}
  </div>
}
