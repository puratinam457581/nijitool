// CARDSタブの入口（商品選択画面）。参考ツールの「商品を選ぶ」画面に配置を合わせた、
// 商品（弾）の大きな画像タイル一覧。カバー画像は商品ごとに暗号化配信され（本物が無いうちは仮画像）、
// カード画像と同じ仕組み（getImageUrl）で復号して表示する。
// 商品はシリーズ（ブースターパック／スターターデッキなど）ごとに分けて並べる（2026-12-07。src/lib/productSeries.ts）
import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { coverImageKey, getImageUrl } from '../lib/images'
import { groupProductsBySeries } from '../lib/productSeries'
import type { ProductMetaRow } from '../lib/db'

interface ProductSelectorProps {
  products: ProductMetaRow[]
  cardCountByProductId: Map<string, number>
  totalCardCount: number
  onSelectProduct: (productId: string) => void
  onViewAll: () => void
}

export function ProductSelector({ products, cardCountByProductId, totalCardCount, onSelectProduct, onViewAll }: ProductSelectorProps) {
  const seriesGroups = groupProductsBySeries(products)

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-8 p-4 sm:p-8">
      <button
        type="button"
        onClick={onViewAll}
        className="flex items-center justify-between gap-3 rounded-xl bg-primary px-6 py-5 text-left text-white shadow-[0_8px_20px_rgba(11,43,76,0.25)] transition-transform hover:-translate-y-0.5 hover:brightness-110"
      >
        <span className="flex flex-col gap-0.5">
          <span className="text-lg font-bold">すべてのカードを見る</span>
          <span className="text-sm text-white/80">商品（弾）を問わず、収録されている全カードをまとめて見る（{totalCardCount}枚）</span>
        </span>
        <ChevronRight className="size-6 shrink-0" />
      </button>

      {seriesGroups.map((group) => (
        <section key={group.seriesKey} className="flex flex-col gap-3">
          <h2 className="text-sm font-bold text-text-muted">{group.label}</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {group.products.map((product) => (
              <ProductTile
                key={product.id}
                product={product}
                cardCount={cardCountByProductId.get(product.id) ?? 0}
                onClick={() => onSelectProduct(product.id)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function ProductTile({
  product,
  cardCount,
  onClick,
}: {
  product: ProductMetaRow
  cardCount: number
  onClick: () => void
}) {
  const [coverUrl, setCoverUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void getImageUrl(coverImageKey(product.id), 'large').then((url) => {
      if (!cancelled) setCoverUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [product.id])

  return (
    <button type="button" onClick={onClick} className="group flex flex-col gap-2 text-left">
      <span className="block overflow-hidden rounded-lg shadow-[0_6px_16px_rgba(11,43,76,0.18)] transition-transform group-hover:-translate-y-1" style={{ aspectRatio: '3 / 2' }}>
        {coverUrl ? (
          <img src={coverUrl} alt={product.name} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-sky-light font-latin text-xs font-bold text-text-muted">
            {product.id}
          </span>
        )}
      </span>
      <span className="flex flex-col gap-0.5 px-0.5">
        <span className="font-latin text-[10px] font-bold tracking-widest text-text-muted">{product.id}</span>
        <span className="line-clamp-2 text-sm font-bold text-text-main">{product.name}</span>
        <span className="text-xs text-text-muted">
          {product.releaseDate} ・ {cardCount}枚
        </span>
      </span>
    </button>
  )
}
