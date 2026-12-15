import { useMemo, useState } from 'react'
import { TYPE_LABEL, CLASS_LABEL, COLOR_LABEL } from '../../../../src/lib/cardLabels.ts'
import { cardStatus, type CardStatus } from '../lib/cardStatus.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type { ProductDetail } from '../types'
import { pendingEffect, revision } from '../lib/battleSuggestions'
import { battleStatuses, battleStatus } from '../../../../src/lib/battle/definition.ts'

type StatusFilter = 'all' | CardStatus

const REVIEW_SKILL = '$nijitool-card-effects'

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
  onBattle,
}: {
  products: ProductDetail[]
  onOpenCard: (code: string, cardId: string) => void
  onNewCard: () => void
  onNewProduct: () => void
  onEditProduct: (code: string) => void
  onDeploy: () => void
  onBattle: () => void
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')

  const [onlyPending, setOnlyPending] = useState(false)
  const [message, setMessage] = useState('')
  const pending = products.flatMap(product => product.cards).filter(pendingEffect)
  async function copySnapshotRequest() {
    const list = pending.map(card => card.id + '@' + revision(card)).join('、')
    const request = `${REVIEW_SKILL} 入力ツール ${location.origin} で、次のカード番号と版に限定して登録してください。${list}`
    try {
      await navigator.clipboard.writeText(request)
      setMessage('対象を固定したスキルの指示をコピーしました。Codexに貼り付けてください。')
    } catch {
      setMessage(request)
    }
  }
  const normalizedSearch = search.trim().toLowerCase()

  const sections = useMemo(() => {
    return products.map((product) => {
      const sortedCards = [...product.cards].sort((a, b) => a.id.localeCompare(b.id))
      const enteredCount = sortedCards.filter((card) => cardStatus(card, product.status[card.id]) === 'entered').length
      const needsReviewCount = sortedCards.filter((card) => cardStatus(card, product.status[card.id]) === 'needsReview').length
      const rows = sortedCards.filter((card) => {
        if (onlyPending && !pendingEffect(card)) return false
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
  }, [products, statusFilter, normalizedSearch, onlyPending])

  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-bold">NIJITOOL カード入力</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onBattle} className="rounded border border-indigo-600 px-3 py-1.5 text-sm text-indigo-700">
            一人回しを試す
          </button>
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

      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <label><input type="checkbox" checked={onlyPending} onChange={event => {
          setOnlyPending(event.target.checked)
          setStatusFilter('all')
          setSearch('')
        }} /> 対戦効果の確認待ち（{pending.length}件）</label>
        {pending.length > 0 && <>
          <p>Codexで <code>{REVIEW_SKILL}</code> を選ぶと、現在の確認待ちをまとめて確認します。</p>
          <button type="button" onClick={copySnapshotRequest} className="text-indigo-700 underline">現在の対象を固定してコピー</button>
        </>}
        <span role="status" className="break-all">{message}</span>
      </div>
      {sections.map(({ product, rows, enteredCount, needsReviewCount, total }) => (
        <section key={product.code} className="mb-6">
          <div className="mb-2 flex items-baseline justify-between border-b border-gray-200 pb-1">
            <h2 className="font-bold">
              {product.name}（{product.code}）
              <span className="ml-2 text-xs font-normal">対戦確認待ち {product.cards.filter(pendingEffect).length}件</span>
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
                  <td className="py-1">{card.name || '（未入力）'}
                    {pendingEffect(card) && card.battle?.note && <div className="text-xs text-gray-600">{card.battle.note}</div>}
                  </td>
                  <td className="w-20 py-1 text-xs text-gray-500">{TYPE_LABEL[card.type]}</td>
                  <td className="w-20 py-1 text-xs text-gray-500">
                    {card.type === 'color' ? COLOR_LABEL[card.colors[0]] : card.classes.map((c) => CLASS_LABEL[c]).join('＋')}
                  </td>
                  <td className="w-24 py-1 text-right">
                    <StatusBadge status={cardStatus(card, product.status[card.id])} />
                    {card.type !== 'color' && <span className="ml-1 text-xs text-gray-600">{battleStatuses[battleStatus(card)]}</span>}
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
