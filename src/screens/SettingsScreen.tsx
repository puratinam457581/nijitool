// CONTENTS.md 5-11 画面：設定
// 機能の表示（要素01）、デッキの表示（向き）、カードデータ（版・収録弾・最終更新日・更新を確認）、
// バックアップ（書き出す／読み込む）、鍵を消す、誤りメモ（件数・開く）、変更メモ（件数・開く）、使い方への導線、フッター。
import { useEffect, useRef, useState } from 'react'
import { buildBackup, parseBackupFile, restoreBackup, triggerBackupDownload, type BackupFile } from '../lib/backup'
import { listChangeNotes } from '../lib/changeNotes'
import { clearDeviceKey, db, type ManifestMetaRow, type ProductMetaRow } from '../lib/db'
import { fetchManifest } from '../lib/manifest'
import { syncCardData } from '../lib/dataLoader'
import { listMistakeNotes } from '../lib/mistakeNotes'
import { useSettings } from '../lib/settingsContext'
import { type DeckOrientation, type Settings } from '../lib/settings'
import { SORT_CRITERION_LABEL, type SecondarySortCriterion, type SortCriterion } from '../lib/sort'
import { DeckSync } from '../components/DeckSync'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Footer } from '../components/Footer'
import { NormalPriceSetting } from '../components/NormalPriceSetting'
import { OptionButton } from '../components/OptionButton'
import { Segmented } from '../components/Segmented'
import { Switch } from '../components/Switch'

type BooleanSettingKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]

type FeatureToggleKey =
  | 'showOwnedCount'
  | 'showCheckMark'
  | 'showMistakeNote'
  | 'showOwnedStatusFilter'
  | 'showBackupReminder'
  | 'autoSaveDeck'

const FEATURE_TOGGLES: { key: FeatureToggleKey; label: string }[] = [
  { key: 'showOwnedCount', label: '所持枚数の表示' },
  { key: 'showCheckMark', label: '要確認の印' },
  { key: 'showMistakeNote', label: '誤りメモ' },
  { key: 'showOwnedStatusFilter', label: '所持状況の絞り込み' },
  { key: 'showBackupReminder', label: 'バックアップのお知らせ' },
  { key: 'autoSaveDeck', label: 'デッキの自動保存' },
]

const ORIENTATION_OPTIONS: { value: DeckOrientation; label: string }[] = [
  { value: '10x5', label: '10×5' },
  { value: '5x10', label: '5×10' },
]

const SECONDARY_SORT_CRITERIA: SortCriterion[] = ['cardNumber', 'level', 'power', 'name', 'color', 'class', 'rarity', 'ownedCount']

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
  onOpenChangeNotes?: () => void
  onOpenGuide?: () => void
}

export function SettingsScreen({ onBackupExported, onOpenMistakeNotes, onOpenChangeNotes, onOpenGuide }: SettingsScreenProps) {
  const { settings, setSettings } = useSettings()
  const [manifestMeta, setManifestMeta] = useState<ManifestMetaRow | null>(null)
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'error'>('idle')
  const [updateMessage, setUpdateMessage] = useState<string | null>(null)
  const [isClearKeyConfirmOpen, setIsClearKeyConfirmOpen] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState<BackupFile | null>(null)
  const [mistakeNoteCount, setMistakeNoteCount] = useState(0)
  const [changeNoteCount, setChangeNoteCount] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void db.manifestMeta.get('main').then((row) => setManifestMeta(row ?? null))
    void db.productMeta.toArray().then((rows) => setProducts(rows.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))))
    void listMistakeNotes().then((notes) => setMistakeNoteCount(notes.length))
    void listChangeNotes().then((notes) => setChangeNoteCount(notes.length))
  }, [])

  async function handleFeatureToggle(key: BooleanSettingKey, next: boolean) {
    await setSettings({ [key as string]: next } as Partial<Settings>)
  }

  async function handleOrientationChange(next: DeckOrientation) {
    await setSettings({ deckOrientation: next })
  }

  async function handleSecondarySortChange(next: SecondarySortCriterion) {
    await setSettings({ secondarySortCriterion: next })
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
    triggerBackupDownload(backup)
    await setSettings({ lastBackupAt: backup.exportedAt, dirtySinceBackup: false })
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
    const backup = pendingRestore
    setPendingRestore(null)
    try {
      await restoreBackup(backup)
      window.location.reload()
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'バックアップを復元できませんでした')
    }
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
        <h2 className="text-2xl font-bold text-primary">設定</h2>

        <div className="settings-list mt-4">
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && <SettingsRow title="デッキ同期"><DeckSync /></SettingsRow>}
          <SettingsRow title="機能の表示">
            <div className="flex flex-col gap-3">
              {FEATURE_TOGGLES.map(({ key, label }) => (
                <Switch
                  key={key}
                  checked={settings[key]}
                  onChange={(value) => void handleFeatureToggle(key, value)}
                  label={label}
                />
              ))}
            </div>
          </SettingsRow>

          <SettingsRow title="デッキの表示">
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">デッキ欄の向き</span>
              <Segmented
                value={settings.deckOrientation}
                options={ORIENTATION_OPTIONS}
                onChange={(value) => void handleOrientationChange(value)}
              />
            </div>
          </SettingsRow>

          <SettingsRow title="並べ替えの第2基準">
            <div className="flex flex-col gap-2">
              <p className="text-xs text-text-muted">
                並べ替えの第1基準が同点のカードを、さらにどの基準で並べるか選べます。並べ替えダイアログの第1基準とは別に、ここで決めます。
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <OptionButton
                  label="なし"
                  selected={settings.secondarySortCriterion === 'none'}
                  onClick={() => void handleSecondarySortChange('none')}
                />
                {SECONDARY_SORT_CRITERIA.map((criterion) => (
                  <OptionButton
                    key={criterion}
                    label={SORT_CRITERION_LABEL[criterion]}
                    selected={settings.secondarySortCriterion === criterion}
                    onClick={() => void handleSecondarySortChange(criterion)}
                  />
                ))}
              </div>
            </div>
          </SettingsRow>

          <SettingsRow title="絞り込み条件の保存">
            <div className="flex flex-col gap-2">
              <p className="text-xs text-text-muted">
                オンにすると、カード一覧の絞り込み条件を次回開いたときも覚えておきます。
              </p>
              <Switch
                checked={settings.persistFilterState}
                onChange={(value) => void handleFeatureToggle('persistFilterState', value)}
                label="絞り込み条件を保存する"
              />
            </div>
          </SettingsRow>

          <SettingsRow title="ノーマルの単価">
            <NormalPriceSetting />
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
                デッキ・所持枚数・お気に入り・設定を1つのファイルにまとめて書き出します。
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
                  最後に書き出した日:{' '}
                  {settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString('ja-JP') : 'まだありません'}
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

          {settings.showMistakeNote && (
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
          )}

          <SettingsRow title="変更メモ">
            <div className="flex items-center gap-2">
              <span className="text-sm text-text-main">{changeNoteCount}件</span>
              <button
                type="button"
                onClick={onOpenChangeNotes}
                className="w-fit rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary"
              >
                開く
              </button>
            </div>
          </SettingsRow>

          <SettingsRow title="使い方">
            <button
              type="button"
              onClick={onOpenGuide}
              className="w-fit rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary"
            >
              使い方を見る
            </button>
          </SettingsRow>
        </div>
      </div>

      <Footer dataVersion={manifestMeta?.version} onOpenGuide={onOpenGuide} />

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
          message="この端末のデッキ・所持枚数・誤りメモと、バックアップに含まれる設定を置き換えます。デッキを同期している場合は、復元後にクラウド側のデッキも取り込みます。"
          confirmLabel="置き換える"
          tone="danger"
          onConfirm={() => void handleConfirmRestore()}
          onCancel={() => setPendingRestore(null)}
        />
      )}
    </div>
  )
}
