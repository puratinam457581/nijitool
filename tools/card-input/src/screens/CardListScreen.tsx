import { useMemo, useState } from 'react'
import { TYPE_LABEL, CLASS_LABEL, COLOR_LABEL } from '../../../../src/lib/cardLabels.ts'
import { cardStatus, type CardStatus } from '../lib/cardStatus.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type { ProductDetail } from '../types'

type StatusFilter = 'all' | CardStatus

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'unentered', label: '未入力' },
  { value: 'entered', label: '入力済み' },
  { value: 'needsReview', label: '要確認' },
]

export function CardListScreen({
  products,
  onOpenCard,
  onNewCard,
  onNewProduct,
  onEditProduct,
  onDeploy,
}: {
  products: ProductDetail[]
  onOpenCard: (code: string, cardId: string) => void
  onNewCard: () => void
  onNewProduct: () => void
  onEditProduct: (code: string) => void
  onDeploy: () => void
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')

  const normalizedSearch = search.trim().toLowerCase()

  const sections = useMemo(() => {
    return products.map((product) => {
      const sortedCards = [...product.cards].sort((a, b) => a.id.localeCompare(b.id))
      const enteredCount = sortedCards.filter((card) => cardStatus(card, product.status[card.id]) === 'entered').length
      const needsReviewCount = sortedCards.filter((card) => cardStatus(card, product.status[card.id]) === 'needsReview').length
      const rows = sortedCards.filter((card) => {
        const status = cardStatus(card, product.status[card.id])
        if (statusFilter !== 'all' && status !== statusFilter) return false
        if (!normalizedSearch) return true
        return (
          card.id.toLowerCase().includes(normalizedSearch) ||
          card.name.toLowerCase().includes(normalizedSearch) ||
          card.nameKana.toLowerCase().includes(normalizedSearch)
        )
      })
      return { product, rows, enteredCount, needsReviewCount, total: sortedCards.length }
    })
  }, [products, statusFilter, normalizedSearch])

  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-bold">NIJITOOL カード入力</h1>
        <div className="flex gap-2">
          <button type="button" onClick={onDeploy} className="rounded bg-green-700 px-3 py-1.5 text-sm text-white">
            本番に反映
          </button>
          <button type="button" onClick={onNewCard} className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white">
            ＋ 新規カード追加
          </button>
          <button type="button" onClick={onNewProduct} className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white">
            ＋ 新しい商品を追加
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="番号・名前で検索"
          className="w-56 rounded border border-gray-300 px-2 py-1 text-sm"
        />
        <div className="flex gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={
                'rounded px-2 py-1 text-xs ' + (statusFilter === f.value ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700')
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {sections.map(({ product, rows, enteredCount, needsReviewCount, total }) => (
        <section key={product.code} className="mb-6">
          <div className="mb-2 flex items-baseline justify-between border-b border-gray-200 pb-1">
            <h2 className="font-bold">
              {product.name}（{product.code}）
              <button
                type="button"
                onClick={() => onEditProduct(product.code)}
                className="ml-2 text-xs font-normal text-indigo-600"
              >
                編集
              </button>
            </h2>
            <span className="text-sm text-gray-600">
              入力済み {enteredCount}/{total}枚{needsReviewCount > 0 && `・要確認 ${needsReviewCount}件`}
            </span>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {rows.map((card) => (
                <tr
                  key={card.id}
                  onClick={() => onOpenCard(product.code, card.id)}
                  className="cursor-pointer border-b border-gray-100 hover:bg-gray-50"
                >
                  <td className="w-40 py-1 font-mono text-xs text-gray-500">{card.id}</td>
                  <td className="py-1">{card.name || <span className="text-gray-400">（未入力）</span>}</td>
                  <td className="w-20 py-1 text-xs text-gray-500">{TYPE_LABEL[card.type]}</td>
                  <td className="w-20 py-1 text-xs text-gray-500">
                    {card.type === 'color' ? COLOR_LABEL[card.colors[0]] : card.classes.map((c) => CLASS_LABEL[c]).join('＋')}
                  </td>
                  <td className="w-24 py-1 text-right">
                    <StatusBadge status={cardStatus(card, product.status[card.id])} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-2 text-center text-xs text-gray-400">
                    該当するカードがありません
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}
