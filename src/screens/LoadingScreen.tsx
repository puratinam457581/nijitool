// CONTENTS.md 5-15: 読み込み中
import { CenteredPanel } from '../components/CenteredPanel'
import { Logo } from '../components/Logo'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import type { LoadProgress } from '../lib/dataLoader'

export function LoadingScreen({ progress }: { progress: LoadProgress }) {
  const percent = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100)
  return (
    <ScreenSkeleton>
      <div className="panel flex w-full max-w-sm flex-col items-center p-7 text-center">
        <Logo />
        <p className="mt-6 text-sm text-text-muted">
          {progress.label || 'カードデータを準備しています'}
          {progress.total > 0 && `（${progress.done}/${progress.total}）`}
        </p>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-sky-light">
          <div
            className="h-full rounded-full bg-secondary transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </ScreenSkeleton>
  )
}

export function LoadingErrorScreen({
  message,
  canUsePrevious,
  onRetry,
  onUsePrevious,
}: {
  message: string
  canUsePrevious: boolean
  onRetry: () => void
  onUsePrevious: () => void
}) {
  return (
    <CenteredPanel>
      <div className="flex flex-col items-center text-center">
        <Logo />
        <p className="mt-6 text-sm text-error" role="alert">
          {message}
        </p>
        <div className="mt-6 flex w-full flex-col gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="h-11 w-full rounded-full bg-primary font-bold text-white transition hover:-translate-y-px hover:brightness-110"
          >
            やり直す
          </button>
          {canUsePrevious && (
            <button
              type="button"
              onClick={onUsePrevious}
              className="h-11 w-full rounded-full border border-primary font-bold text-primary transition hover:-translate-y-px"
            >
              前のデータで開く
            </button>
          )}
        </div>
      </div>
    </CenteredPanel>
  )
}
