// 設定を画面をまたいで共有するための入れ物。「機能の表示」切替（CONTENTS.md 5-11 要素01）を
// カード一覧・カード詳細・絞り込みダイアログなど、離れた場所から参照するために使う。
// `liveQuery`でDexieの`settings`テーブルを直接購読するので、`markDirtySinceBackup`のように
// Reactの外（デッキ保存・所持枚数変更の処理）からDBを書き換えても、ここへすぐ反映される
import { liveQuery } from 'dexie'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_SETTINGS, getSettings, updateSettings, type Settings } from './settings'

interface SettingsContextValue {
  settings: Settings
  /** 変更をDBへ保存する。他の画面にもすぐ反映される（liveQuery経由） */
  setSettings: (patch: Partial<Settings>) => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS)

  useEffect(() => {
    const subscription = liveQuery(() => getSettings()).subscribe(setSettingsState)
    return () => subscription.unsubscribe()
  }, [])

  async function setSettings(patch: Partial<Settings>) {
    await updateSettings(patch)
  }

  return <SettingsContext.Provider value={{ settings, setSettings }}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings は SettingsProvider の内側でのみ使えます')
  return ctx
}
