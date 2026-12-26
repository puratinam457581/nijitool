import { useId, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { FilterDialog } from '../../../../src/components/FilterDialog'
import { buildFilterChips, DEFAULT_FILTER_STATE, matchesFilter, type FilterState } from '../../../../src/lib/filter'
import { matchesKeyword, normalizeForSearch } from '../../../../src/lib/search'
import { isStarterDeck, starterContents } from '../../../../src/lib/starterDeck.ts'
import { TYPE_LABEL, CLASS_LABEL, COLOR_LABEL } from '../../../../src/lib/cardLabels.ts'
import { cardStatus, type CardStatus } from '../lib/cardStatus.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type { ProductDetail } from '../types'
import { pendingEffect, revision } from '../lib/battleSuggestions'
import { battleStatuses, battleStatus } from '../../../../src/lib/battle/definition.ts'

type StatusFilter = 'all' | CardStatus

export interface CardListState {
  statusFilter: StatusFilter
  search: string
  filters: FilterState
  onlyPending: boolean
  openProducts: Record<string, boolean>
  openMatches: Record<string, boolean>
}

export const INITIAL_CARD_LIST_STATE: CardListState = {
  statusFilter: 'all',
  search: '',
  filters: DEFAULT_FILTER_STATE,
  onlyPending: false,
  openProducts: {},
  openMatches: {},
}

const NO_OWNED_COUNTS = new Map<string, number>()

const REVIEW_SKILL = '$nijitool-card-effects'

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'unentered', label: '未入力' },
  { value: 'entered', label: '入力済み' },
  { value: 'needsReview', label: '要確認' },
]

export function CardListScreen({
  state,
  setState,
  products,
  onOpenCard,
  onNewCard,
  onNewProduct,
  onEditProduct,
  onDeploy,
  onBattle,
}: {
  state: CardListState
  setState: Dispatch<SetStateAction<CardListState>>
  products: ProductDetail[]
  onOpenCard: (code: string, cardId: string) => void
  onNewCard: () => void
  onNewProduct: () => void
  onEditProduct: (code: string) => void
  onDeploy: () => void
  onBattle: () => void
}) {
  const { statusFilter, search, filters, onlyPending } = state
  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [message, setMessage] = useState('')
  const tablePrefix = useId()
  const groups = useMemo(() => products.map(product => ({
    product,
    // 商品で絞ったとき、再録カードは選択した商品の行だけを表示する。
    cards: product.cards.map(card => ({ ...card, products: [product.code] }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  })), [products])
  const allCards = useMemo(() => groups.flatMap(group => group.cards), [groups])
  const pending = useMemo(() => products.flatMap(product => product.cards).filter(pendingEffect), [products])
  const productNames = useMemo(() => new Map(products.map(product => [product.code, product])), [products])
  const chips = buildFilterChips(filters, productNames)
  const normalizedSearch = search.trim().normalize('NFKC')
  const isFiltering = Boolean(normalizedSearch || statusFilter !== 'all' || onlyPending || chips.length)

  function updateQuery(patch: Partial<Pick<CardListState, 'statusFilter' | 'search' | 'filters' | 'onlyPending'>>) {
    setState(previous => ({ ...previous, ...patch, openMatches: {} }))
  }

  function matchesSearchAndStatus(card: (typeof allCards)[number], product: ProductDetail) {
    if (onlyPending && !pendingEffect(card)) return false
    if (statusFilter !== 'all' && cardStatus(card, product.status[card.id]) !== statusFilter) return false
    return !normalizedSearch || normalizeForSearch(card.id).includes(normalizeForSearch(normalizedSearch))
      || matchesKeyword(card, normalizedSearch)
  }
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
  const sections = groups.map(({ product, cards }) => {
    const enteredCount = cards.filter(card => cardStatus(card, product.status[card.id]) === 'entered').length
    const needsReviewCount = cards.filter(card => cardStatus(card, product.status[card.id]) === 'needsReview').length
    const pendingCount = cards.filter(pendingEffect).length
    const candidates = cards.filter(card => matchesSearchAndStatus(card, product))
    const rows = candidates.filter(card => matchesFilter(card, filters, NO_OWNED_COUNTS))
    return { product, rows, candidates, enteredCount, needsReviewCount, pendingCount, total: cards.length }
  })
  const visibleSections = sections.filter(section => !isFiltering || section.rows.length > 0)
  const rowCount = sections.reduce((sum, section) => sum + section.rows.length, 0)

  return (
    <div className="input-library mx-auto max-w-6xl p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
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
          onChange={(e) => updateQuery({ search: e.target.value })}
          placeholder="番号・名前・効果・タグで検索"
          aria-label="カードを検索"
          className="w-64 max-w-full rounded border border-gray-300 px-3 py-2 text-sm"
        />
        <button type="button" onClick={() => setFilterDialogOpen(true)}
          className="flex min-h-9 items-center gap-2 rounded border border-border bg-surface px-3 text-sm font-bold text-primary">
          <SlidersHorizontal size={16} aria-hidden="true" />
          絞り込み{chips.length > 0 && `（${chips.length}）`}
        </button>
        <div className="flex gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={statusFilter === f.value}
              onClick={() => updateQuery({ statusFilter: f.value })}
              className={
                'rounded px-2 py-1 text-xs ' + (statusFilter === f.value ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700')
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {isFiltering && <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-text-muted">
        <span role="status">該当 {rowCount}件</span>
        {chips.map(chip => <button key={chip.text} type="button"
          onClick={() => updateQuery({ filters: chip.clear(filters) })}
          aria-label={`${chip.text}を解除`}
          className="inline-flex items-center gap-1 rounded-full bg-sky-light px-3 py-1 text-primary">
          {chip.text}<X size={14} aria-hidden="true" />
        </button>)}
        <button type="button" className="px-2 py-1 text-secondary underline"
          onClick={() => updateQuery({ search: '', statusFilter: 'all', filters: DEFAULT_FILTER_STATE, onlyPending: false })}>
          検索・絞り込みを解除
        </button>
      </div>}

      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <label><input type="checkbox" checked={onlyPending}
          onChange={event => updateQuery({ onlyPending: event.target.checked })} /> 対戦効果の確認待ち（{pending.length}件）</label>
        {pending.length > 0 && <>
          <p>Codexで <code>{REVIEW_SKILL}</code> を選ぶと、現在の確認待ちをまとめて確認します。</p>
          <button type="button" onClick={copySnapshotRequest} className="text-indigo-700 underline">現在の対象を固定してコピー</button>
        </>}
        <span role="status" className="break-all">{message}</span>
      </div>
      {visibleSections.length === 0 && <p className="px-4 py-8 text-center text-text-muted">
        {isFiltering ? '条件に一致するカードがありません。' : '商品がありません。'}
      </p>}
      {visibleSections.map(({ product, rows, enteredCount, needsReviewCount, pendingCount, total }) => {
        const expansion = isFiltering ? 'openMatches' : 'openProducts'
        const open = state[expansion][product.code] ?? isFiltering
        const tableId = `${tablePrefix}-${product.code}`
        return (
          <section key={product.code} className="mb-3">
            <div className="flex items-center justify-between gap-x-3">
              <h2 className="min-w-0 flex-1">
                <button type="button" aria-expanded={open} aria-controls={tableId}
                  onClick={() => setState(previous => ({
                    ...previous,
                    [expansion]: { ...previous[expansion], [product.code]: !open },
                  }))}
                  className="flex min-h-10 w-full items-center gap-2 text-left font-bold">
                  <ChevronDown size={17} aria-hidden="true" className={open ? 'shrink-0' : '-rotate-90 shrink-0'} />
                  <span>{product.name}（{product.code}）</span>
                </button>
              </h2>
              <span className="text-xs text-text-muted">
                {isFiltering ? `該当 ${rows.length}件` : `入力済み ${enteredCount}/${total}枚`}
                {needsReviewCount > 0 && `・要確認 ${needsReviewCount}件`}
                {pendingCount > 0 && `・対戦確認待ち ${pendingCount}件`}
              </span>
              <button type="button" onClick={() => onEditProduct(product.code)}
                aria-label={`${product.code}の商品情報を編集`} className="px-2 py-2 text-xs font-bold text-secondary">
                編集
              </button>
            </div>
            {isStarterDeck(product.code) && <StarterSummary cards={product.cards} code={product.code} />}
            <div id={tableId} hidden={!open}>
              {open && <table className="w-full border-t border-border text-sm">
                <tbody>
                  {rows.map((card) => (
                    <tr
                      key={card.id}
                      onClick={() => onOpenCard(product.code, card.id)}
                      className="cursor-pointer border-b border-gray-100 hover:bg-gray-50"
                    >
                      <td className="w-40 py-1 font-mono text-xs text-gray-500">{card.id}</td>
                      <td className="py-1"><button type="button" className="text-left font-medium"
                        onClick={event => {
                          event.stopPropagation()
                          onOpenCard(product.code, card.id)
                        }}>{card.name || '（未入力）'}</button>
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
              </table>}
            </div>
          </section>
        )
      })}
      {filterDialogOpen && <FilterDialog value={filters} allCards={allCards}
        cardsForCount={sections.flatMap(section => section.candidates)}
        productNameById={productNames} ownedCountByPrintingId={NO_OWNED_COUNTS}
        showOwnedStatusFilter={false} includeColorCards showClassIcons={false}
        onApply={next => updateQuery({ filters: next })} onClose={() => setFilterDialogOpen(false)} />}
    </div>
  )
}

/** スターターデッキの1箱の中身（本体の「購入数」で足す内容）。合計がずれていたら入力の誤りを知らせる */
function StarterSummary({ cards, code }: { cards: ProductDetail['cards']; code: string }) {
  const contents = starterContents(cards.map(card => ({ ...card, products: [code] })), code)
  return (
    <p className={'px-6 pb-2 text-xs ' + (contents.complete ? 'text-text-muted' : 'font-bold text-red-700')}>
      1箱の中身：チャンネル{contents.channel}枚、デッキ{contents.main}枚（SDRは通常版と★版を1枚ずつ×{contents.sdrKinds}種類、ほか4枚×{contents.fourKinds}種類）
      {!contents.complete && '。チャンネル1枚・デッキ50枚になるまで、本体の「購入数」は使えません。カードの不足やレアリティ（SDR）を確認してください。SDRのカードには、★版（レアリティ「SDR★★」）の登録も必要です'}
    </p>
  )
}
