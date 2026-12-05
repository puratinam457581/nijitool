// 小窓（ダイアログ）の共通の枠。CONTENTS.md・DESIGN.md 5-1「小窓」「下から出る小窓」
import { X } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'

interface DialogProps {
  ariaLabel: string
  onClose: () => void
  maxWidthPx?: number
  children: ReactNode
}

export function Dialog({ ariaLabel, onClose, maxWidthPx = 560, children }: DialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(8,38,64,0.55)] backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(event) => event.stopPropagation()}
        className="dialog-panel relative max-h-[90vh] w-full overflow-y-auto sm:max-h-[85vh]"
        style={{ maxWidth: maxWidthPx }}
      >
        <div className="rainbow-gradient h-1 w-full" />
        <div className="flex justify-center py-1.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="閉じる"
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full text-text-muted hover:bg-sky-light hover:text-text-main"
        >
          <X className="size-5" />
        </button>

        {children}
      </div>
    </div>
  )
}
