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
    title: '6. 一人回しで練習する（PC）',
    body: 'BATTLEで2つのデッキと先攻を選びます。デッキコードからも追加できます。対戦中はカードをクリックして行動を選ぶか、ドラッグ中に強調されるエリアへ置いてください。カードにカーソルを乗せると拡大できます。フィールドのライバーの左下には、効果を反映した現在のパワーが表示されます。表になったカラーラインのカードと、にじエリアで獲得した枠には色が付きます。左に対戦ログ、右に現在の指示が表示されます。山札やログからカードを選ぶときは、中央で画像を確認できます。「盤面を確認」で選択を保ったまま場を見られます。「一手戻る」で直前の操作とログを取り消せます。',
  },
  {
    title: '7. 対戦用の効果を直す（PC）',
    body: 'ローカルのカード入力ツールでカードを開き、「対戦用の効果」で発動条件や処理の順番を入力します。「保存前の確認」と「練習盤面で試す」で動きを確かめ、「対戦対応済み」を選んで保存します。入力ツールの「一人回しを試す」では、保存した内容をすぐ確認できます。通常のNIJITOOLには、既存の暗号化データを反映してから届きます。',
  },
  {
    title: '8. データを守る',
    body: '設定からGoogleでログインすると、端末とクラウドのデッキをまとめます。その後は同じアカウントでログインした端末間で、保存したデッキが自動で同期されます。所持枚数の移行には「バックアップ」を使ってください。',
  },
  {
    title: '9. カードデータの誤りを見つけたら',
    body: 'カード詳細の「誤りメモ」に、気づいたことを書き残せます。後でまとめて見返せるよう、設定画面からも一覧を開けます。',
  },
]

export function GuideScreen() {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="mb-6 font-display text-2xl font-extrabold italic text-primary">使い方</h1>
        <div className="guide-list">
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
