// CONTENTS.md 共通要素（画面上部の帯）・メッセージ文言08
// 最後のバックアップから14日以上たち、その間にデッキか所持枚数を変えたときだけ表示する
import { useState } from 'react'
import { buildBackup, triggerBackupDownload } from '../lib/backup'
import { shouldShowBackupReminder } from '../lib/settings'
import { useSettings } from '../lib/settingsContext'

export function BackupReminderBanner() {
  const { settings, setSettings } = useSettings()
  const [isClosed, setIsClosed] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  if (isClosed || !shouldShowBackupReminder(settings)) return null

  const days = settings.lastBackupAt
    ? Math.floor((Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24))
    : null

  async function handleExportNow() {
    setIsExporting(true)
    try {
      const backup = await buildBackup()
      triggerBackupDownload(backup)
      await setSettings({ lastBackupAt: backup.exportedAt, dirtySinceBackup: false })
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="flex items-center gap-2 border-l-4 border-warning bg-warning-light px-2 py-1.5 text-xs text-text-main sm:px-4 sm:text-sm">
      <span className="flex-1">
        {days !== null ? `前回のバックアップから${days}日経過` : 'バックアップ未作成'}
      </span>
      <button
        type="button"
        onClick={() => void handleExportNow()}
        disabled={isExporting}
        className="shrink-0 rounded-full bg-warning px-3 py-2 text-xs font-bold text-primary hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isExporting ? '書き出し中…' : '今すぐ書き出す'}
      </button>
      <button
        type="button"
        onClick={() => setIsClosed(true)}
        aria-label="閉じる"
        className="size-9 shrink-0 text-lg text-text-muted hover:text-text-main"
      >
        ×
      </button>
    </div>
  )
}
