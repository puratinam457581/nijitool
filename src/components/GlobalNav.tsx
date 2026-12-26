// 部品: グローバルナビ（CONTENTS.md 1-3）。PC・スマホとも、上のバーの右端の☰から各画面へ移動する
import { Banknote, BookOpen, Home, Layers, LayoutGrid, Menu, Settings as SettingsIcon, ShoppingCart, Swords, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Logo } from './Logo'

export type NavTab = 'home' | 'cards' | 'decks' | 'memo' | 'sell' | 'battle' | 'guide' | 'settings'

const NAV_ITEMS: { value: NavTab; label: string; description: string; icon: typeof Home }[] = [
  { value: 'home', label: 'HOME', description: 'トップ', icon: Home },
  { value: 'cards', label: 'CARDS', description: 'カードを探す', icon: LayoutGrid },
  { value: 'decks', label: 'DECKS', description: 'デッキを組む', icon: Layers },
  { value: 'memo', label: 'MEMO', description: '買い物メモ', icon: ShoppingCart },
  { value: 'sell', label: 'SELL', description: '買取メモ', icon: Banknote },
  { value: 'battle', label: 'BATTLE', description: '一人回し', icon: Swords },
  { value: 'guide', label: 'GUIDE', description: '使い方', icon: BookOpen },
  { value: 'settings', label: 'SETTINGS', description: '設定', icon: SettingsIcon },
]

interface GlobalNavProps {
  active: NavTab
  onNavigate: (tab: NavTab) => void
}

/** 白い上部バー。左にロゴ、右に今の画面名と☰（DESIGN.md 7） */
export function GlobalNavHeader({ active, onNavigate }: GlobalNavProps) {
  const [isOpen, setIsOpen] = useState(false)
  const current = NAV_ITEMS.find((item) => item.value === active)

  useEffect(() => {
    if (!isOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [isOpen])

  function go(tab: NavTab) {
    setIsOpen(false)
    onNavigate(tab)
  }

  return (
    <header className="relative z-40 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-1.5 shadow-sm sm:px-6">
      <button type="button" onClick={() => go('home')} aria-label="トップへ" className="shrink-0">
        <Logo />
      </button>
      <div className="flex items-center gap-2">
        <span className="font-display text-sm font-bold tracking-wide text-primary">{current?.label}</span>
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-label="メニュー"
          aria-expanded={isOpen}
          className="flex size-11 items-center justify-center rounded-full text-primary hover:bg-sky-light"
        >
          {isOpen ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {isOpen && (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-label="メニューを閉じる"
            onClick={() => setIsOpen(false)}
            className="absolute inset-x-0 top-full h-dvh cursor-default bg-[rgba(8,38,64,0.45)]"
          />
          <nav aria-label="メイン" className="menu-panel absolute right-2 top-full mt-1 w-64 overflow-hidden rounded-xl border border-border bg-surface shadow-xl sm:right-4">
            <div className="rainbow-gradient h-1 w-full" />
            {NAV_ITEMS.map(({ value, label, description, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-label={label}
                aria-current={active === value ? 'page' : undefined}
                onClick={() => go(value)}
                // 一人回しはPC向けなので、スマホ幅ではメニューに出さない
                className={`w-full items-center gap-3 px-4 py-3 text-left hover:bg-sky-light ${value === 'battle' ? 'hidden sm:flex' : 'flex'} ${active === value ? 'bg-sky-light text-primary' : 'text-text-main'}`}
              >
                <Icon className="size-5 shrink-0 text-primary" />
                <span className="font-display text-sm font-bold tracking-wide">{label}</span>
                <span className="ml-auto text-xs text-text-muted">{description}</span>
              </button>
            ))}
          </nav>
        </>
      )}
    </header>
  )
}
