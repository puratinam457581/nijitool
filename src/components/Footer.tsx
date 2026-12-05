// 部品: フッター（CONTENTS.md 8. フッター）。トップ・設定・使い方の一番下に置く想定
interface FooterProps {
  dataVersion?: string
}

export function Footer({ dataVersion }: FooterProps) {
  return (
    <footer className="bg-footer px-4 py-6 text-center text-xs text-white/70">
      <p>このツールは個人が作った非公式のファンツールです。ANYCOLOR株式会社・株式会社タカラトミーとは関係ありません</p>
      <p className="mt-1">カードの画像・テキストの権利は各権利者に帰属します</p>
      {dataVersion && <p className="mt-2">カードデータ版 {dataVersion}</p>}
      <p className="mt-2">© プラチナ</p>
    </footer>
  )
}
