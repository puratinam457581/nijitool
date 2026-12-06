// カード一覧 要素06相当の拡張。商品（弾）のタイルを並べ、押すとその弾のカードだけに絞る。
// 実物の商品パッケージ画像は無いため、商品コード・名前・発売日・枚数を乗せたタイルで表現する
import type { ProductMetaRow } from '../lib/db'

interface ProductSelectorProps {
  products: ProductMetaRow[]
  cardCountByProductId: Map<string, number>
  totalCardCount: number
  selectedProductId: string | null
  onSelect: (productId: string | null) => void
}

export function ProductSelector({
  products,
  cardCountByProductId,
  totalCardCount,
  selectedProductId,
  onSelect,
}: ProductSelectorProps) {
  return (
    <div className="flex gap-2 overflow-x-auto border-b border-border bg-surface px-3 py-2 sm:px-4">
      <ProductTile
        label="すべて"
        sublabel={`${totalCardCount}枚`}
        selected={selectedProductId === null}
        onClick={() => onSelect(null)}
      />
      {products.map((product) => (
        <ProductTile
          key={product.id}
          label={product.name}
          sublabel={`${cardCountByProductId.get(product.id) ?? 0}枚`}
          code={product.id}
          selected={selectedProductId === product.id}
          onClick={() => onSelect(product.id)}
        />
      ))}
    </div>
  )
}

function ProductTile({
  label,
  sublabel,
  code,
  selected,
  onClick,
}: {
  label: string
  sublabel: string
  code?: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex shrink-0 flex-col gap-0.5 px-4 py-2 text-left transition-colors ${
        selected ? 'bg-primary text-white' : 'bg-sky-light text-text-main hover:bg-border/60'
      }`}
      style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)' }}
    >
      {code && (
        <span className={`font-latin text-[10px] font-bold tracking-widest ${selected ? 'text-sky-light' : 'text-text-muted'}`}>
          {code}
        </span>
      )}
      <span className="whitespace-nowrap text-sm font-bold">{label}</span>
      <span className={`text-[11px] ${selected ? 'text-sky-light' : 'text-text-muted'}`}>{sublabel}</span>
    </button>
  )
}
