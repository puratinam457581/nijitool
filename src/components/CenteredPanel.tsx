import type { ReactNode } from 'react'

/** DESIGN.md 4-1: 空のグラデーションの全面背景の中央に、白いパネルを1枚置く */
export function CenteredPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-sky-gradient p-4">
      <div className="panel w-full max-w-[420px] p-8">{children}</div>
    </div>
  )
}
