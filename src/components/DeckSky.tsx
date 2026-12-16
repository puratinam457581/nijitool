import { Check, ChevronRight, Layers, Minus, Plus, Search, SlidersHorizontal, Swords } from 'lucide-react'
import { classIconUrl } from '../lib/cardLabels'
import type { NavTab } from './GlobalNav'

const suits = ['luna', 'sol', 'comet', 'stella'] as const
const order = [0,0,1,1,1,2,2,3,3,3,0,0,1,1,2,2,2,3,3,0,0,0,2,2,1,1,3,3,0,0,2,2,3,3,0,1,1,1,2,2,0,0,3,3,3,2,2,1,1,1]

// 自作クラスマークを使い、プレビュー用の架空のカードを描く。
function SampleCards({ count, grouped = false }: { count: number; grouped?: boolean }) {
  return Array.from({length:count}, (_,i) => {
    const suit = suits[grouped ? order[i] : i % suits.length]
    return <span className={'sample-card ' + suit} key={i}>
      <img src={classIconUrl(suit)} alt=""/>
    </span>
  })
}

export function DeckSky() {
  return <div className="product-shot" aria-hidden="true">
    <div className="screen-demo">
      <div className="demo-toolbar"><Layers/> デッキ編成 <strong>50 / 50</strong></div>
      <div className="demo-workspace">
        <div className="demo-grid"><SampleCards count={order.length} grouped /></div>
        <div className="demo-analysis">
          <b>デッキ分析</b>
          <div className="level-bars">{[8,7,10,7,5,6,4,3].map((level,i) => <i key={i} style={{height:level*10+'%'}}/>)}</div>
          <b>カードの色</b>
          <div className="color-wheel"/>
          <span><Check/>ルール確認済み</span>
        </div>
      </div>
    </div>
    <div className="phone-demo">
      <b>カードリスト</b>
      <div><Search/>カードを検索</div>
      <section><SampleCards count={9}/></section>
      <footer><Search/><Layers/><SlidersHorizontal/></footer>
    </div>
  </div>
}

const features = [
  { title:'カード検索', body:'名前や効果を検索。色やクラス、レベルで候補を絞り込めます。', target:'cards', action:'カードを探す' },
  { title:'所持枚数の管理', body:'カードの詳細で枚数を記録。デッキに足りないカードを確認できます。', target:'cards', action:'カードリストを開く' },
  { title:'デッキ制作', body:'チャンネルを選んで50枚を編成。ルール違反やレベルの偏りをチェックできます。', target:'decks', action:'デッキ一覧へ' },
  { title:'一人回し', body:'PCで2つのデッキを対戦させて、初手やカード効果の組み合わせを試せます。', target:'battle', action:'一人回しを開く' },
] as const

export function FeatureTour({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  return <section className="feature-tour" aria-labelledby="feature-title">
    <div className="section-kicker">FEATURES</div>
    <h2 id="feature-title">NIJITOOLでできること</h2>
    <div className="tour-grid">
      {features.map(({title,body,target,action},index) =>
        <button key={title} onClick={() => onNavigate(target)}>
          <span className="tour-art" aria-hidden="true">
            {index === 0 && <><SampleCards count={3}/><Search/></>}
            {index === 1 && <><SampleCards count={1}/><span className="counter-demo"><Minus/>3<Plus/></span></>}
            {index === 2 && <><SampleCards count={3}/><span className="count-demo"><Check/>50 / 50</span></>}
            {index === 3 && <><SampleCards count={1}/><Swords/><SampleCards count={2}/></>}
          </span>
          <strong>{title}</strong>
          <span className="tour-description">{body}</span>
          <span className="tour-link">{action}<ChevronRight size={16}/></span>
        </button>
      )}
    </div>
  </section>
}
