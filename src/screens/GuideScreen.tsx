// CONTENTS.md 5-13 画面：使い方。初めての人向けに、最低限の説明文だけを置く
import { Footer } from '../components/Footer'

interface GuideSection {
  title: string
  body: string
}

const SECTIONS: GuideSection[] = [
  {
    title: '1. はじめに',
    body: '最初に開いたときだけ、パスワードの入力が必要です（カードデータを守るためです）。一度入れれば、次からは聞かれません。iPhoneでは「ホーム画面に追加」しておくと、アプリのように開けます。',
  },
  {
    title: '2. カードを探す',
    body: 'CARDSタブで、カード名やキーワードで検索したり、色・クラス・Lvなどで絞り込んだりできます。並べ替えも用意しています。カードをタップすると詳しい情報が見られます。',
  },
  {
    title: '3. 所持枚数を記録する',
    body: 'カードの詳細で、持っている枚数（0〜99）を入れておけます。デッキを組むときに、足りないカードがひと目で分かります。',
  },
  {
    title: '4. デッキを組む',
    body: 'DECKSタブで「新しいデッキ」を押し、チャンネル（代表するライバー）を選ぶとデッキ編成が始まります。候補からカードを選んで追加・削除してください（PCでは右クリックでも操作できます）。50枚ちょうど・同じ番号は4枚までなどのルール違反は、自動で一覧に表示されます。',
  },
  {
    title: '5. デッキを書き出す・送る',
    body: 'デッキ編成の「書き出す」から、デッキ画像（PNG）・デッキコード・QRコード・テキストを作れます。QRコードを読み取ったり、デッキコードを貼り付けたりすると、他の端末でも同じデッキを読み込めます。',
  },
  {
    title: '6. データを守る',
    body: '所持枚数やデッキは、この端末の中だけに保存されます。設定画面の「バックアップ」から、ときどき書き出して保存しておくと、万が一データが消えても読み込みで元に戻せます。',
  },
  {
    title: '7. カードデータの誤りを見つけたら',
    body: 'カード詳細の「誤りメモ」に、気づいたことを書き残せます。後でまとめて見返せるよう、設定画面からも一覧を開けます。',
  },
]

export function GuideScreen() {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="mb-6 font-display text-2xl font-extrabold italic text-primary">使い方</h1>
        <div className="flex flex-col gap-6">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="mb-1 text-base font-bold text-text-main">{section.title}</h2>
              <p className="text-sm leading-relaxed text-text-muted">{section.body}</p>
            </section>
          ))}
        </div>
      </div>
      <Footer />
    </div>
  )
}
