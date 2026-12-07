// 商品選択画面（ProductSelector）で、商品をシリーズ（BP・SDなど）ごとにグループ分けする。
// 商品番号の先頭のアルファベット部分をシリーズの見分けに使うので、新しいシリーズ（例: EX）が増えても
// このファイルを直さずに自動でグループが増える。見出しの日本語名だけ、知っているシリーズ分をSERIES_LABELに持つ
// （知らないシリーズはアルファベットの符号そのままを見出しにする）
import type { ProductMetaRow } from './db'

/** 知っているシリーズの符号→日本語の見出し。カード入力ツールの「分類」選択でも使う */
export const SERIES_LABEL: Record<string, string> = {
  BP: 'ブースターパック',
  SD: 'スターターデッキ',
}

export interface ProductSeriesGroup {
  seriesKey: string
  label: string
  products: ProductMetaRow[]
}

/** 商品番号の先頭のアルファベット部分（シリーズの符号）を取り出す */
export function seriesKeyOf(productId: string): string {
  return productId.match(/^[A-Za-z]+/)?.[0] ?? productId
}

/** シリーズはアルファベット順、各シリーズの中は商品番号の新しい方（数字の大きい方）が先頭（左）に来る順番にする */
export function groupProductsBySeries(products: ProductMetaRow[]): ProductSeriesGroup[] {
  const groups = new Map<string, ProductMetaRow[]>()
  for (const product of products) {
    const key = seriesKeyOf(product.id)
    const list = groups.get(key)
    if (list) {
      list.push(product)
    } else {
      groups.set(key, [product])
    }
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([seriesKey, items]) => ({
      seriesKey,
      label: SERIES_LABEL[seriesKey] ?? seriesKey,
      products: [...items].sort((a, b) => b.id.localeCompare(a.id)),
    }))
}
