// CONTENTS.md 5-14: パスワード入力
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { CenteredPanel } from '../components/CenteredPanel'
import { Logo } from '../components/Logo'
import type { PasswordReason } from '../hooks/useCardDataBootstrap'

const DESCRIPTION: Record<PasswordReason, string> = {
  first: 'カードデータを開くためのパスワードを入力してください。',
  'key-invalid': 'カードデータが新しくなりました。パスワードを入力してください。',
  'key-cleared': '鍵を消去しました。もう一度パスワードを入力してください。',
}

export function PasswordScreen({
  reason,
  passwordError,
  onSubmit,
}: {
  reason: PasswordReason
  passwordError: boolean
  onSubmit: (password: string) => void
}) {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length === 0) return
    onSubmit(password)
  }

  return (
    <CenteredPanel>
      <div className="flex flex-col items-center text-center">
        <Logo />
        <p className="mt-6 text-sm text-text-muted">{DESCRIPTION[reason]}</p>

        <form onSubmit={handleSubmit} className="mt-6 w-full">
          <div className="relative">
            <input
              type={visible ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="パスワード"
              autoFocus
              className="h-11 w-full rounded-md border border-border bg-surface px-3 pr-10 text-text-main outline-none focus:border-secondary focus:ring-[3px] focus:ring-secondary/20"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? 'パスワードを隠す' : 'パスワードを表示'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted"
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {passwordError && (
            <p className="mt-2 text-sm text-error" role="alert">
              パスワードが違います
            </p>
          )}

          <button
            type="submit"
            className="mt-4 h-11 w-full rounded-full bg-primary font-bold text-white transition hover:-translate-y-px hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            disabled={password.length === 0}
          >
            開く
          </button>
        </form>
      </div>
    </CenteredPanel>
  )
}
