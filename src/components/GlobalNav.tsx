// 部品: グローバルナビ（CONTENTS.md 1-3）。
import { BookOpen, Home, Layers, LayoutGrid, Settings as SettingsIcon, Swords } from 'lucide-react'
import { Logo } from './Logo'

export type NavTab = 'home' | 'cards' | 'decks' | 'battle' | 'guide' | 'settings'

const NAV_ITEMS: { value: NavTab; label: string; icon: typeof Home }[] = [
  { value: 'home', label: 'HOME', icon: Home },
  { value: 'cards', label: 'CARDS', icon: LayoutGrid },
  { value: 'decks', label: 'DECKS', icon: Layers },
  { value: 'battle', label: 'BATTLE', icon: Swords },
  { value: 'guide', label: 'GUIDE', icon: BookOpen },
  { value: 'settings', label: 'SETTINGS', icon: SettingsIcon },
]

interface GlobalNavProps {
  active: NavTab
  onNavigate: (tab: NavTab) => void
}

/** [PC] 画面上部の横並びナビ。白い上部バー、選択中は下に7色グラデーションの線（DESIGN.md 7） */
export function GlobalNavHeader({ active, onNavigate }: GlobalNavProps) {
  return (
    <header className="hidden shrink-0 items-center justify-between border-b border-border bg-surface px-6 py-3 shadow-sm sm:flex">
      <button type="button" onClick={() => onNavigate('home')} className="shrink-0">
        <Logo />
      </button>
      <nav className="tabs flex" aria-label="メイン">
        {NAV_ITEMS.map(({ value, label, icon: Icon }) => (
          <button
            key={value} aria-current={active === value ? 'page' : undefined}
            type="button"
            onClick={() => onNavigate(value)}
            className="flex items-center gap-1.5 text-sm font-bold tracking-wide"
          >
            <Icon size={16} className="hidden lg:block" />
            <span className={active === value ? 'text-primary' : 'text-text-muted hover:text-text-main'}>{label}</span>

          </button>
        ))}
      </nav>
    </header>
  )
}

/** [スマホ] 画面下部のタブ。アイコン＋短いラベル */
export function GlobalNavTabBar({ active, onNavigate }: GlobalNavProps) {
  return (
    // ホーム画面に追加して開いたとき（Safariの帯が無く、画面の物理的な下端まで使われる）でも
    // タブが端末の下端（ホームインジケーターのジェスチャー領域）に詰まって見えないよう、下に少し余白を足す。
    // env(safe-area-inset-bottom)は対応端末では実際の安全領域ぶんに、無い場合は0になるので、
    // max()でその場合も最低限の余白（0.5rem）を確保する
    <nav aria-label="メイン" className="mobile-tabs flex shrink-0 border-t border-border bg-surface pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden">
      {NAV_ITEMS.filter(({ value }) => value !== 'battle').map(({ value, label, icon: Icon }) => (
        <button
          key={value} aria-current={active === value ? 'page' : undefined}
          type="button"
          onClick={() => onNavigate(value)}
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-bold ${
            active === value ? 'text-primary' : 'text-text-muted'
          }`}
        >
          <Icon className="size-5" />
          {label}
        </button>
      ))}
    </nav>
  )
}
