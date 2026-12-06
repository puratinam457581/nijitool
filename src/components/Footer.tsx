// 部品: フッター（CONTENTS.md 8. フッター）。トップ・設定・使い方の一番下に置く
interface FooterProps {
  dataVersion?: string
  /** 「使い方」へのリンク。省略時はリンクを出さない（使い方画面自身に置くときなど） */
  onOpenGuide?: () => void
}

export function Footer({ dataVersion, onOpenGuide }: FooterProps) {
  return (
    <footer className="bg-footer px-4 py-6 text-center text-xs text-white/70">
      <p>このツールは個人が作った非公式のファンツールです。ANYCOLOR株式会社・株式会社タカラトミーとは関係ありません</p>
      <p className="mt-1">カードの画像・テキストの権利は各権利者に帰属します</p>
      {dataVersion && <p className="mt-2">カードデータ版 {dataVersion}</p>}
      {onOpenGuide && (
        <p className="mt-2">
          <button type="button" onClick={onOpenGuide} className="underline hover:text-white">
            使い方
          </button>
        </p>
      )}
      <p className="mt-2">© プラチナ</p>
    </footer>
  )
}
