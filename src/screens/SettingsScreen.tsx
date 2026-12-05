// CONTENTS.md 5-11 画面：設定
// 今回作る範囲: デッキの表示（向き）、デッキの自動保存、カードデータ（版・収録弾・最終更新日・更新を確認）、
// バックアップ（書き出す／読み込む）、鍵を消す、誤りメモ（件数・開く）、フッター。
// 機能の表示切替一覧・使い方への導線は、本体の機能ができてから追加する
import { useEffect, useRef, useState } from 'react'
import { backupFileName, buildBackup, parseBackupFile, restoreBackup, type BackupFile } from '../lib/backup'
import { clearDeviceKey, db, type ManifestMetaRow, type ProductMetaRow } from '../lib/db'
import { fetchManifest } from '../lib/manifest'
import { syncCardData } from '../lib/dataLoader'
import { listMistakeNotes } from '../lib/mistakeNotes'
import { getSettings, updateSettings, type DeckOrientation } from '../lib/settings'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Footer } from '../components/Footer'
import { Segmented } from '../components/Segmented'
import { Switch } from '../components/Switch'

const ORIENTATION_OPTIONS: { value: DeckOrientation; label: string }[] = [
  { value: '10x5', label: '10×5' },
  { value: '5x10', label: '5×10' },
]

interface SettingsRowProps {
  title: string
  children: React.ReactNode
}

function SettingsRow({ title, children }: SettingsRowProps) {
  return (
    <div className="flex flex-col gap-2 border-b border-border py-5 first:pt-0 last:border-b-0 sm:flex-row sm:gap-6">
      <h3 className="shrink-0 text-sm font-bold text-text-main sm:w-40">{title}</h3>
      <div className="flex-1">{children}</div>
    </div>
  )
}

interface SettingsScreenProps {
  onBackupExported?: () => void
  onOpenMistakeNotes?: () => void
}

export function SettingsScreen({ onBackupExported, onOpenMistakeNotes }: SettingsScreenProps) {
  const [autoSave, setAutoSave] = useState(true)
  const [orientation, setOrientation] = useState<DeckOrientation>('10x5')
  const [lastBackupAt, setLastBackupAt] = useState<string | undefined>(undefined)
  const [manifestMeta, setManifestMeta] = useState<ManifestMetaRow | null>(null)
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'error'>('idle')
  const [updateMessage, setUpdateMessage] = useState<string | null>(null)
  const [isClearKeyConfirmOpen, setIsClearKeyConfirmOpen] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState<BackupFile | null>(null)
  const [mistakeNoteCount, setMistakeNoteCount] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void getSettings().then((settings) => {
      setAutoSave(settings.autoSaveDeck)
      setOrientation(settings.deckOrientation)
      setLastBackupAt(settings.lastBackupAt)
    })
    void db.manifestMeta.get('main').then((row) => setManifestMeta(row ?? null))
    void db.productMeta.toArray().then((rows) => setProducts(rows.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))))
    void listMistakeNotes().then((notes) => setMistakeNoteCount(notes.length))
  }, [])

  async function handleAutoSaveToggle(next: boolean) {
    await updateSettings({ autoSaveDeck: next })
    setAutoSave(next)
  }

  async function handleOrientationChange(next: DeckOrientation) {
    await updateSettings({ deckOrientation: next })
    setOrientation(next)
  }

  async function handleCheckUpdate() {
    setUpdateStatus('checking')
    setUpdateMessage(null)
    try {
      const manifest = await fetchManifest()
      const keyRow = await db.deviceKey.get('main')
      if (!keyRow) throw new Error('鍵が見つかりませんでした')
      await syncCardData(keyRow.key, manifest)
      window.location.reload()
    } catch (error) {
      setUpdateStatus('error')
      setUpdateMessage(error instanceof Error ? error.message : '更新の確認に失敗しました')
    }
  }

  async function handleClearKey() {
    setIsClearKeyConfirmOpen(false)
    await clearDeviceKey()
    window.location.reload()
  }

  async function handleExportBackup() {
    const backup = await buildBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = backupFileName(new Date())
    link.click()
    URL.revokeObjectURL(url)

    const settings = await updateSettings({ lastBackupAt: backup.exportedAt })
    setLastBackupAt(settings.lastBackupAt)
    onBackupExported?.()
  }

  function handleImportClick() {
    setRestoreError(null)
    fileInputRef.current?.click()
  }

  async function handleFileSelected(file: File) {
    try {
      const text = await file.text()
      const backup = parseBackupFile(text)
      setRestoreError(null)
      setPendingRestore(backup)
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'このファイルはバックアップとして読み込めません')
    }
  }

  async function handleConfirmRestore() {
    if (!pendingRestore) return
    await restoreBackup(pendingRestore)
    setPendingRestore(null)
    window.location.reload()
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
        <h2 className="text-lg font-bold text-text-main">設定</h2>

        <div className="mt-4">
          <SettingsRow title="デッキの表示">
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">デッキ欄の向き</span>
              <Segmented value={orientation} options={ORIENTATION_OPTIONS} onChange={(value) => void handleOrientationChange(value)} />
            </div>
          </SettingsRow>

          <SettingsRow title="デッキの自動保存">
            <Switch checked={autoSave} onChange={(value) => void handleAutoSaveToggle(value)} label="自動保存" />
          </SettingsRow>

          <SettingsRow title="カードデータ">
            <div className="flex flex-col gap-1 text-sm text-text-main">
              <p>
                版: <span className="font-bold">{manifestMeta?.version ?? '-'}</span>
              </p>
              <p>
                最終更新日:{' '}
                <span className="font-bold">
                  {manifestMeta ? new Date(manifestMeta.updatedAt).toLocaleDateString('ja-JP') : '-'}
                </span>
              </p>
              <p>
                収録弾:{' '}
                <span className="font-bold">
                  {products.length > 0 ? products.map((product) => product.name).join('、') : '-'}
                </span>
              </p>
              <button
                type="button"
                onClick={() => void handleCheckUpdate()}
                disabled={updateStatus === 'checking'}
                className="mt-2 w-fit rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {updateStatus === 'checking' ? '確認中…' : '更新を確認'}
              </button>
              {updateMessage && <p className="text-xs text-error">{updateMessage}</p>}
            </div>
          </SettingsRow>

          <SettingsRow title="バックアップ">
            <div className="flex flex-col gap-2">
              <p className="text-xs text-text-muted">
                デッキ・所持枚数・設定を1つのファイルにまとめて書き出します。
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportBackup()}
                  className="w-fit rounded-full bg-primary px-4 py-2 text-xs font-bold text-white hover:brightness-110"
                >
                  書き出す
                </button>
                <button
                  type="button"
                  onClick={handleImportClick}
                  className="w-fit rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary"
                >
                  読み込む
                </button>
                <span className="text-xs text-text-muted">
                  最後に書き出した日: {lastBackupAt ? new Date(lastBackupAt).toLocaleDateString('ja-JP') : 'まだありません'}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void handleFileSelected(file)
                }}
              />
              {restoreError && <p className="text-xs text-error">{restoreError}</p>}
            </div>
          </SettingsRow>

          <SettingsRow title="鍵を消す">
            <div className="flex flex-col gap-2">
              <p className="text-xs text-text-muted">
                端末に保存しているカードデータの鍵を消します。次に開いたときにパスワードの入力が必要になります。
              </p>
              <button
                type="button"
                onClick={() => setIsClearKeyConfirmOpen(true)}
                className="w-fit rounded-full border border-error px-4 py-2 text-xs font-bold text-error hover:bg-error/5"
              >
                鍵を消す
              </button>
            </div>
          </SettingsRow>

          <SettingsRow title="誤りメモ">
            <div className="flex items-center gap-2">
              <span className="text-sm text-text-main">{mistakeNoteCount}件</span>
              <button
                type="button"
                onClick={onOpenMistakeNotes}
                className="w-fit rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary"
              >
                開く
              </button>
            </div>
          </SettingsRow>
        </div>
      </div>

      <Footer dataVersion={manifestMeta?.version} />

      {isClearKeyConfirmOpen && (
        <ConfirmDialog
          message="鍵を消します。次に開いたときにパスワードの入力が必要になります。よろしいですか？"
          confirmLabel="鍵を消す"
          tone="danger"
          onConfirm={() => void handleClearKey()}
          onCancel={() => setIsClearKeyConfirmOpen(false)}
        />
      )}

      {pendingRestore && (
        <ConfirmDialog
          message="今のデッキと所持枚数を、バックアップの内容に置き換えます。よろしいですか？"
          confirmLabel="置き換える"
          tone="danger"
          onConfirm={() => void handleConfirmRestore()}
          onCancel={() => setPendingRestore(null)}
        />
      )}
    </div>
  )
}
