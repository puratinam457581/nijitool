// 画面：買い物メモ。上からメモの切り替え、合計金額、「カード」「自由記入」「購入済み」
import { Plus, Trash2 } from 'lucide-react'
import { liveQuery } from 'dexie'
import { useEffect, useMemo, useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Dialog } from '../components/Dialog'
import { PriceInput } from '../components/PriceInput'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { ShoppingAddForm } from '../components/ShoppingAddForm'
import { Stepper } from '../components/Stepper'
import { printingDisplayLabel } from '../lib/cardLabels'
import { db, type CardPriceRow, type ShoppingItem, type ShoppingMemo } from '../lib/db'
import { getImageUrl } from '../lib/images'
import { useOwnedCounts } from '../lib/ownedCounts'
import { searchCards } from '../lib/search'
import {
  addFreeItem, buyItem, cardPrice, clearBoughtItems, createMemo, deleteMemo, lastMemoId, listMemos, MAX_MEMO_NAME_LENGTH,
  MAX_TEXT_LENGTH, memoIdOf, rememberMemo, removeItem, renameMemo, setCardPrice, setFreePrice, setItemPrinting,
  setItemQuantity, shoppingTotal, unbuyItem,
} from '../lib/shoppingList'
import type { Card } from '../types/card'

const SEARCH_LIMIT = 30
const yen = (amount: number) => `¥${amount.toLocaleString('ja-JP')}`
const priceClass = 'order-last flex w-full items-center justify-end gap-1.5 text-sm text-text-muted sm:order-none sm:w-auto'
const subButtonClass = 'rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-bold text-text-main hover:border-secondary'

function CardImage({ image, name }: { image?: string; name: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    if (image) void getImageUrl(image, 'small').then((next) => { if (!cancelled) setUrl(next) })
    return () => { cancelled = true }
  }, [image])
  return (
    <div className="flex h-[78px] w-14 shrink-0 items-center justify-center overflow-hidden rounded-[4%] bg-sky-light">
      {url && <img src={url} alt={name} className="max-h-full max-w-full object-contain" />}
    </div>
  )
}

const checkboxClass = 'size-6 shrink-0 accent-[var(--color-success)]'
const sectionClass = 'rounded-md border border-border bg-surface'
const headingClass = 'border-b border-border bg-sky-light px-3 py-2 text-sm font-bold text-text-main'
const deleteClass = 'flex size-9 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-sky-light hover:text-error'

export function ShoppingMemoScreen() {
  const [data, setData] = useState<{ items: ShoppingItem[]; cards: Card[]; memos: ShoppingMemo[]; prices: CardPriceRow[] } | null>(null)
  const [selectedId, setSelectedId] = useState(lastMemoId)
  /** 名前の入力窓（id が無ければ新しく作る） */
  const [naming, setNaming] = useState<{ id?: string; name: string } | null>(null)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [ownedCounts] = useOwnedCounts()
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [pickedCard, setPickedCard] = useState<Card | null>(null)
  const [text, setText] = useState('')
  /** 枚数やイラストを聞いてから購入済みにする行 */
  const [buying, setBuying] = useState<{ item: ShoppingItem; count: number; printingId: string } | null>(null)
  const [isClearOpen, setIsClearOpen] = useState(false)

  useEffect(() => {
    const subscription = liveQuery(async () => ({
      items: await db.shoppingItems.toArray(),
      cards: await db.cards.toArray(),
      memos: await db.shoppingMemos.toArray(),
      prices: await db.cardPrices.toArray(),
    })).subscribe(setData)
    return () => subscription.unsubscribe()
  }, [])

  const cardsById = useMemo(() => new Map((data?.cards ?? []).map((card) => [card.id, card])), [data])
  const owned = useMemo(() => new Map(ownedCounts.map((row) => [row.printingId, row.count])), [ownedCounts])
  const prices = useMemo(() => new Map((data?.prices ?? []).map((row) => [row.printingId, row.price])), [data])
  const results = useMemo(
    () => (keyword.trim() ? searchCards((data?.cards ?? []).filter((card) => card.type !== 'color'), keyword) : []),
    [data, keyword],
  )

  if (!data) return <ScreenSkeleton />

  const memos = listMemos(data.memos, data.items)
  const memo = memos.find((m) => m.id === selectedId) ?? memos[0]
  const totals = memos.map((m) => ({ memo: m, ...shoppingTotal(data.items.filter((item) => memoIdOf(item, data.memos) === m.id), cardsById, prices) }))
  const current = totals.find((t) => t.memo.id === memo.id)!
  const grandTotal = totals.reduce((sum, t) => sum + t.total, 0)
  const items = data.items.filter((item) => memoIdOf(item, data.memos) === memo.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  const cardItems = items.filter((item) => !item.bought && item.cardId)
  const freeItems = items.filter((item) => !item.bought && !item.cardId)
  const boughtItems = items.filter((item) => item.bought)
  const totalCards = cardItems.reduce((sum, item) => sum + item.quantity, 0)

  const printingLabel = (card: Card | undefined, printingId: string | null | undefined) => {
    const printing = card?.printings.find((p) => p.printingId === printingId)
    return printing ? printingDisplayLabel(printing) : 'どれでもよい'
  }

  function check(item: ShoppingItem) {
    const card = item.cardId ? cardsById.get(item.cardId) : undefined
    const needsPrinting = Boolean(item.cardId) && !item.printingId
    const single = card?.printings.length === 1 ? card.printings[0].printingId : ''
    if (!item.cardId || (item.quantity === 1 && (!needsPrinting || single))) {
      void buyItem(item.id, 1, single || undefined)
      return
    }
    setBuying({ item, count: item.quantity, printingId: item.printingId ?? single })
  }

  function select(id: string) {
    setSelectedId(id)
    rememberMemo(id)
  }

  async function saveName() {
    if (!naming?.name.trim()) return
    if (naming.id) await renameMemo(naming.id, naming.name)
    else select(await createMemo(naming.name))
    setNaming(null)
  }

  function closeSearch() {
    setIsSearchOpen(false)
    setPickedCard(null)
    setKeyword('')
  }

  const buyingCard = buying?.item.cardId ? cardsById.get(buying.item.cardId) : undefined

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-3 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="font-display text-2xl font-extrabold italic text-primary">買い物メモ</h1>
          <p className="text-sm text-text-muted">チェックすると、所持枚数に足されます</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {totals.map((t) => (
            <button
              key={t.memo.id}
              type="button"
              aria-pressed={t.memo.id === memo.id}
              onClick={() => select(t.memo.id)}
              className={`max-w-full rounded-full border px-3 py-1.5 text-left text-xs font-bold ${t.memo.id === memo.id ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-text-main hover:border-secondary'}`}
            >
              <span className="break-all">{t.memo.name}</span>
              <span className="ml-2 font-normal opacity-80">{yen(t.total)}</span>
            </button>
          ))}
          <button type="button" onClick={() => setNaming({ name: '' })} className={`${subButtonClass} flex items-center gap-1`}>
            <Plus className="size-4" />新しいメモ
          </button>
        </div>

        <div className={`${sectionClass} flex flex-col gap-2 p-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-all text-sm font-bold text-text-main">{memo.name}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setNaming({ id: memo.id, name: memo.name })} className={subButtonClass}>名前を変える</button>
              {memos.length > 1 && <button type="button" onClick={() => setIsDeleteOpen(true)} className={subButtonClass}>メモを削除</button>}
            </div>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-sm text-text-muted">このメモの合計 <span className="ml-1 text-2xl font-extrabold text-primary" data-testid="memo-total">{yen(current.total)}</span></p>
            {memos.length > 1 && <p className="text-sm text-text-muted">全部の合計 <span className="ml-1 font-bold text-text-main" data-testid="grand-total">{yen(grandTotal)}</span></p>}
          </div>
          {current.missing > 0 && <p className="text-xs text-text-muted">金額が未入力の行が{current.missing}件あります（合計に含めていません）</p>}
        </div>

        <section className={sectionClass} aria-label="カード">
          <div className={`${headingClass} flex items-center justify-between gap-2`}>
            <h2>カード（{totalCards}枚）</h2>
            <button type="button" onClick={() => setIsSearchOpen(true)} className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-white">
              <Plus className="size-4" />カードを追加
            </button>
          </div>
          {cardItems.length === 0 && <p className="px-3 py-6 text-center text-sm text-text-muted">まだありません。「カードを追加」のほか、カードの詳細やデッキの画面からも追加できます。</p>}
          <ul>
            {cardItems.map((item) => {
              const card = cardsById.get(item.cardId!)
              const printing = card?.printings.find((p) => p.printingId === item.printingId) ?? card?.printings[0]
              const name = card?.name ?? `不明なカード（${item.cardId}）`
              const count = item.printingId
                ? owned.get(item.printingId) ?? 0
                : card?.printings.reduce((sum, p) => sum + (owned.get(p.printingId) ?? 0), 0) ?? 0
              const unit = cardPrice(card, item.printingId, prices)
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2 last:border-b-0 sm:flex-nowrap">
                  <input type="checkbox" checked={false} onChange={() => check(item)} aria-label={`${name}を購入済みにする`} className={checkboxClass} />
                  <CardImage image={printing?.image} name={name} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="truncate text-sm font-bold text-text-main">{name}</p>
                    <p className="text-xs text-text-muted">{item.cardId}・所持 {count}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {card && card.printings.length > 1 && (
                        <select
                          value={item.printingId ?? ''}
                          onChange={(event) => void setItemPrinting(item, event.target.value || null)}
                          aria-label={`${name}のイラスト`}
                          className="h-8 rounded-md border border-border bg-surface px-1 text-xs text-text-main"
                        >
                          <option value="">どれでもよい</option>
                          {card.printings.map((p) => <option key={p.printingId} value={p.printingId}>{printingDisplayLabel(p)}</option>)}
                        </select>
                      )}
                      <Stepper value={item.quantity} min={1} max={99} onChange={(value) => void setItemQuantity(item.id, value)} label={name} />
                    </div>
                  </div>
                  <div className={priceClass}>
                    <PriceInput price={unit.price} target={unit.printingId} onChange={(target, price) => { if (target) void setCardPrice(target, price) }} label={`${name}の単価`} />
                    <span>円 × {item.quantity} =</span>
                    <span className="min-w-16 text-right font-bold text-text-main">{unit.price === null ? '—' : yen(unit.price * item.quantity)}</span>
                  </div>
                  <button type="button" onClick={() => void removeItem(item.id)} aria-label={`${name}をメモから消す`} className={deleteClass}>
                    <Trash2 className="size-4" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section className={sectionClass} aria-label="自由記入">
          <h2 className={headingClass}>自由記入</h2>
          <form
            className="flex gap-2 p-3"
            onSubmit={(event) => {
              event.preventDefault()
              void addFreeItem(text, memo.id).then(() => setText(''))
            }}
          >
            <input
              type="text"
              value={text}
              maxLength={MAX_TEXT_LENGTH}
              onChange={(event) => setText(event.target.value)}
              placeholder="例：スリーブ、ブースター2箱"
              aria-label="自由記入の項目"
              className="h-10 min-w-0 flex-1 rounded-md border border-border px-3 text-sm outline-none focus:border-secondary"
            />
            <button type="submit" disabled={!text.trim()} className="rounded-full bg-primary px-4 text-sm font-bold text-white disabled:opacity-40">追加</button>
          </form>
          <ul>
            {freeItems.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-3 py-2 sm:flex-nowrap">
                <input type="checkbox" checked={false} onChange={() => check(item)} aria-label={`${item.text}を購入済みにする`} className={checkboxClass} />
                <p className="min-w-0 flex-1 break-words text-sm text-text-main">{item.text}</p>
                <div className={priceClass}>
                  <PriceInput price={item.price ?? null} target={item.id} onChange={(_, price) => void setFreePrice(item.id, price)} label={`${item.text}の単価`} />
                  <span>円 ×</span>
                  <Stepper value={item.quantity} min={1} max={99} onChange={(value) => void setItemQuantity(item.id, value)} label={item.text ?? ''} />
                  <span>=</span>
                  <span className="min-w-16 text-right font-bold text-text-main">{item.price === undefined ? '—' : yen(item.price * item.quantity)}</span>
                </div>
                <button type="button" onClick={() => void removeItem(item.id)} aria-label={`${item.text}をメモから消す`} className={deleteClass}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {boughtItems.length > 0 && (
          <section className={sectionClass} aria-label="購入済み">
            <div className={`${headingClass} flex items-center justify-between gap-2`}>
              <h2>購入済み</h2>
              <button type="button" onClick={() => setIsClearOpen(true)} className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-bold text-text-main hover:border-secondary">
                購入済みを消す
              </button>
            </div>
            <ul>
              {boughtItems.map((item) => {
                const card = item.cardId ? cardsById.get(item.cardId) : undefined
                const label = item.cardId
                  ? `${card?.name ?? item.cardId}（${printingLabel(card, item.boughtPrintingId)}）×${item.quantity}`
                  : item.text
                return (
                  <li key={item.id} className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
                    <input type="checkbox" checked onChange={() => void unbuyItem(item.id)} aria-label={`${label}の購入済みを外す`} className={checkboxClass} />
                    <p className="min-w-0 flex-1 break-words text-sm text-text-muted line-through">{label}</p>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>

      {isSearchOpen && (
        <Dialog ariaLabel="カードを追加" onClose={closeSearch}>
          <div className="flex flex-col gap-3 p-4">
            <h2 className="pr-8 text-base font-bold text-text-main">カードを追加</h2>
            {pickedCard ? (
              <>
                <div className="flex items-center gap-3">
                  <CardImage image={pickedCard.printings[0]?.image} name={pickedCard.name} />
                  <div>
                    <p className="text-sm font-bold text-text-main">{pickedCard.name}</p>
                    <p className="text-xs text-text-muted">{pickedCard.id}</p>
                  </div>
                </div>
                <ShoppingAddForm card={pickedCard} memoId={memo.id} />
                <button type="button" onClick={() => setPickedCard(null)} className="self-start text-sm font-bold text-secondary hover:underline">
                  別のカードを選ぶ
                </button>
              </>
            ) : (
              <>
                <input
                  autoFocus
                  type="text"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="名前・効果・タグ・番号で検索"
                  aria-label="カードを検索"
                  className="h-11 rounded-md border border-border px-3 text-sm outline-none focus:border-secondary"
                />
                {keyword.trim() && <p className="text-xs text-text-muted">{results.length}件{results.length > SEARCH_LIMIT && `（先頭の${SEARCH_LIMIT}件を表示。言葉を足すと絞れます）`}</p>}
                <ul className="flex max-h-[50dvh] flex-col overflow-y-auto">
                  {results.slice(0, SEARCH_LIMIT).map((card) => (
                    <li key={card.id}>
                      <button type="button" onClick={() => setPickedCard(card)} className="flex w-full items-center gap-3 border-b border-border py-2 text-left hover:bg-sky-light">
                        <CardImage image={card.printings[0]?.image} name={card.name} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-text-main">{card.name}</span>
                          <span className="block text-xs text-text-muted">{card.id}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Dialog>
      )}

      {buying && (
        <Dialog ariaLabel="購入した内容" onClose={() => setBuying(null)} maxWidthPx={400}>
          <div className="flex flex-col gap-4 p-6">
            <p className="pr-6 text-sm font-bold text-text-main">{buyingCard?.name ?? buying.item.cardId}を買いました</p>
            {!buying.item.printingId && buyingCard && buyingCard.printings.length > 1 && (
              <label className="flex items-center gap-2 text-sm text-text-muted">
                買ったイラスト
                <select
                  value={buying.printingId}
                  onChange={(event) => setBuying({ ...buying, printingId: event.target.value })}
                  className="h-9 rounded-md border border-border bg-surface px-2 text-sm text-text-main"
                >
                  <option value="">選んでください</option>
                  {buyingCard.printings.map((p) => <option key={p.printingId} value={p.printingId}>{printingDisplayLabel(p)}</option>)}
                </select>
              </label>
            )}
            {buying.item.quantity > 1 && (
              <div className="flex items-center gap-2 text-sm text-text-muted">
                買った枚数
                <Stepper value={buying.count} min={1} max={buying.item.quantity} onChange={(count) => setBuying({ ...buying, count })} label="買った枚数" />
                <span>／{buying.item.quantity}枚</span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBuying(null)} className="rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main">キャンセル</button>
              <button
                type="button"
                disabled={!buying.printingId}
                onClick={() => {
                  void buyItem(buying.item.id, buying.count, buying.printingId)
                  setBuying(null)
                }}
                className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                購入済みにする
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {naming && (
        <Dialog ariaLabel="メモの名前" onClose={() => setNaming(null)} maxWidthPx={400}>
          <form
            className="flex flex-col gap-4 p-6"
            onSubmit={(event) => {
              event.preventDefault()
              void saveName()
            }}
          >
            <p className="pr-6 text-sm font-bold text-text-main">{naming.id ? 'メモの名前を変える' : '新しいメモ'}</p>
            <input
              autoFocus
              type="text"
              value={naming.name}
              maxLength={MAX_MEMO_NAME_LENGTH}
              onChange={(event) => setNaming({ ...naming, name: event.target.value })}
              placeholder="例：次に買う分"
              aria-label="メモの名前"
              className="h-10 rounded-md border border-border px-3 text-sm outline-none focus:border-secondary"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNaming(null)} className="rounded-full border border-border px-4 py-2 text-sm font-bold text-text-main">キャンセル</button>
              <button type="submit" disabled={!naming.name.trim()} className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
                {naming.id ? '保存' : '作る'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {isDeleteOpen && (
        <ConfirmDialog
          message={`「${memo.name}」と中の項目を削除します。所持枚数はそのままです。`}
          confirmLabel="削除"
          tone="danger"
          onCancel={() => setIsDeleteOpen(false)}
          onConfirm={() => {
            setIsDeleteOpen(false)
            void deleteMemo(memo.id)
          }}
        />
      )}

      {isClearOpen && (
        <ConfirmDialog
          message="購入済みの項目をメモから消します。所持枚数はそのままです。"
          confirmLabel="消す"
          onCancel={() => setIsClearOpen(false)}
          onConfirm={() => {
            setIsClearOpen(false)
            void clearBoughtItems(memo.id)
          }}
        />
      )}
    </div>
  )
}
