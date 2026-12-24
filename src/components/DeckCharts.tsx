// デッキの色分布（COLOR）とLv分布（LEVEL）の縦棒グラフ。公式のデッキ作成画面のグラフに合わせた見た目
// （2026-12-24、ユーザーの指定）。デッキ編成の分析と、新規デッキ作成の右パネルで使う。
// 書き出し画像の同じグラフは src/lib/deckImage.ts が Canvas で描く
import { COLOR_LABEL } from '../lib/cardLabels'
import { chartRatio, type ColorCount, type LevelCount } from '../lib/deckAnalysis'
import type { Color } from '../types/card'

const COLOR_CLASS: Record<Color, string> = {
  R: 'bg-chart-r',
  O: 'bg-chart-o',
  Y: 'bg-chart-y',
  G: 'bg-chart-g',
  B: 'bg-chart-b',
  I: 'bg-chart-i',
  V: 'bg-chart-v',
}

interface Column {
  key: string
  /** 読み上げ・マウスを乗せたときの説明 */
  name: string
  badge: string
  count: number
  barClass: string
  badgeClass: string
}

function Chart({ title, columns }: { title: string; columns: Column[] }) {
  return (
    <div>
      <h4 className="font-display text-sm font-extrabold tracking-wide text-chart-ink">{title}</h4>
      {/* 見出しの下の線と、右端のひし形 */}
      <div aria-hidden="true" className="relative mb-2 mt-1 h-px bg-chart-ink">
        <span className="absolute -right-0.5 top-1/2 size-1.5 -translate-y-1/2 rotate-45 bg-chart-ink" />
      </div>
      <ul className="grid gap-1" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
        {columns.map((column) => (
          <li
            key={column.key}
            title={`${column.name} ${column.count}枚`}
            aria-label={`${column.name} ${column.count}枚`}
            className="flex min-w-0 flex-col items-center gap-1.5"
          >
            <span className="font-display text-xs font-bold tabular-nums text-chart-ink">{column.count}</span>
            <span className="relative h-20 w-3/4 overflow-hidden rounded-[1px] bg-chart-track">
              <span
                className={`absolute inset-x-0 bottom-0 ${column.barClass}`}
                style={{ height: `${chartRatio(column.count) * 100}%` }}
              />
            </span>
            <span
              className={`flex aspect-square w-full max-w-5 items-center justify-center font-display text-[11px] font-extrabold leading-none text-white ${column.badgeClass}`}
            >
              {column.badge}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 幅が広いときは COLOR と LEVEL を横に、狭いときは縦に並べる */
export function DeckCharts({ colors, levels }: { colors: ColorCount[]; levels: LevelCount[] }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-4 @lg:grid-cols-[7fr_11fr] @lg:gap-6">
        <Chart
          title="COLOR"
          columns={colors.map(({ color, count }) => ({
            key: color,
            name: COLOR_LABEL[color],
            badge: color,
            count,
            barClass: COLOR_CLASS[color],
            badgeClass: `rounded-full ${COLOR_CLASS[color]}`,
          }))}
        />
        <Chart
          title="LEVEL"
          columns={levels.map(({ level, count }) => ({
            key: String(level),
            name: `Lv${level}`,
            badge: String(level),
            count,
            barClass: 'bg-chart-ink',
            badgeClass: 'rounded bg-chart-ink',
          }))}
        />
      </div>
    </div>
  )
}
