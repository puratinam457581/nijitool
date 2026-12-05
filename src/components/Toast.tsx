// 部品: トースト（DESIGN.md「トースト」）
interface ToastProps {
  message: string | null
}

export function Toast({ message }: ToastProps) {
  if (!message) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <div className="flex items-center gap-2 rounded-full bg-primary py-2 pl-2 pr-4 text-sm font-bold text-white shadow-[0_6px_16px_rgba(11,43,76,0.3)]">
        <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
        {message}
      </div>
    </div>
  )
}
