// 画面：買取メモ。上から合計（一番高く売る場合・お店ごと）、売るカードの画像一覧、売却済み
import { Plus, Trash2 } from 'lucide-react'
import { liveQuery } from 'dexie'
import { useEffect, useMemo, useState } from 'react'
import { CardSearch } from '../components/CardSearch'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Dialog } from '../components/Dialog'
import { MemoCardImage } from '../components/MemoCardImage'
import { PriceInput } from '../components/PriceInput'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { SellAddForm } from '../components/SellAddForm'
import { Stepper } from '../components/Stepper'
import { printingDisplayLabel } from '../lib/cardLabels'
import { db, type SellRow } from '../lib/db'
import { useOwnedCounts } from '../lib/ownedCounts'
import {
  bestOffer, bestTotal, checkedLabel, MAX_SHOP_NAME_LENGTH, offersOf, removeOffer, removeSellItems, removeShop,
  sellItem, setOffer, setSellQuantity, shopTotals, splitSellRows, unsellItem, type SellItem, type SellOffer,
} from '../lib/sellMemo'
import { MAX_PRICE } from '../lib/shoppingList'
import type { Card, Printing } from '../types/card'

const yen = (amount: number) => `¥${amount.toLocaleString('ja-JP')}`
const sectionClass = 'rounded-md border border-border bg-surface'
const headingClass = 'border-b border-border bg-sky-light px-3 py-2 text-sm font-bold text-text-main'
const subButtonClass = 'rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-bold text-text-main hover:border-secondary'
const primaryButtonClass = 'rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-40'

/** 1枚のカードの買取金額を、お店ごとに入れて比べる */
function OfferEditor({ item, offers, shops }: { item: SellItem; offers: SellOffer[]; shops: string[] }) {
  const [shop, setShop] = useState('')
  const [price, setPrice] = useState('')
  // 金額を打ち直している間は並び順を変えない（行が動くと入力欄から外れるため）
  const [frozen, setFrozen] = useState<string[] | null>(null)
  const sorted = offersOf(offers, item.printingId)
  const rows = frozen ? [...sorted].sort((a, b) => frozen.indexOf(a.id) - frozen.indexOf(b.id)) : sorted
  const digits = price.normalize('NFKC').replace(/\D/g, '')

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-text-muted">お店ごとの買取金額（1枚）</h3>
      {sorted.length === 0 && <p className="text-sm text-text-muted">まだありません。下で、お店と金額を追加してください。</p>}
      <ul className="flex flex-col" onFocus={() => setFrozen((current) => current ?? sorted.map((offer) => offer.id))} onBlur={() => setFrozen(null)}>
        {rows.map((offer) => (
          <li key={offer.id} className={`flex items-center gap-2 border-b border-border px-2 py-2 ${offer.price === sorted[0].price ? 'bg-success/10' : ''}`}>
            <span className="min-w-0 flex-1">
              <span className="block break-all text-sm font-bold text-text-main">{offer.shop}</span>
              <span className="block text-xs text-text-muted">入力：{checkedLabel(offer.checkedAt)}{offer.price === sorted[0].price && '・一番高い'}</span>
            </span>
            <PriceInput price={offer.price} target={offer.shop} onChange={(_, next) => { if (next !== null) void setOffer(item.printingId, offer.shop, next) }} label={`${offer.shop}の買取金額`} />
            <span className="text-sm text-text-muted">円</span>
            <button type="button" onClick={() => void removeOffer(offer.id)} aria-label={`${offer.shop}の金額を消す`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-sky-light hover:text-error">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!shop.trim() || !digits) return
          void setOffer(item.printingId, shop, Math.min(MAX_PRICE, Number(digits))).then(() => {
            setShop('')
            setPrice('')
          })
        }}
      >
        {shops.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {shops.map((name) => (
              <button key={name} type="button" aria-pressed={shop === name} onClick={() => setShop(name)} className={`max-w-full break-all rounded-full border px-3 py-1 text-xs font-bold ${shop === name ? 'border-primary bg-primary text-white' : 'border-border text-text-main hover:border-secondary'}`}>
                {name}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input type="text" value={shop} maxLength={MAX_SHOP_NAME_LENGTH} onChange={(event) => setShop(event.target.value)} placeholder="お店の名前" aria-label="お店の名前" className="h-10 min-w-0 flex-1 rounded-md border border-border px-3 text-sm outline-none focus:border-secondary" />
          <input type="text" inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="金額" aria-label="買取金額" className="h-10 w-24 rounded-md border border-border px-3 text-right text-sm outline-none focus:border-secondary" />
          <span className="text-sm text-text-muted">円</span>
          <button type="submit" disabled={!shop.trim() || !digits} className={primaryButtonClass}>追加</button>
        </div>
      </form>
    </div>
  )
}

export function SellMemoScreen() {
  const [data, setData] = useState<{ rows: SellRow[]; cards: Card[] } | null>(null)
  const [ownedCounts] = useOwnedCounts()
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [pickedCard, setPickedCard] = useState<Card | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [sellCount, setSellCount] = useState<number | null>(null)
  const [isClearOpen, setIsClearOpen] = useState(false)
  const [deletingShop, setDeletingShop] = useState<string | null>(null)

  useEffect(() => {
    const subscription = liveQuery(async () => ({ rows: await db.sellRows.toArray(), cards: await db.cards.toArray() })).subscribe(setData)
    return () => subscription.unsubscribe()
  }, [])

  const found = useMemo(() => {
    const map = new Map<string, { card: Card; printing: Printing }>()
    for (const card of data?.cards ?? []) for (const printing of card.printings) map.set(printing.printingId, { card, printing })
    return map
  }, [data])

  if (!data) return <ScreenSkeleton />

  const { selling, sold, offers, shops } = splitSellRows(data.rows)
  const best = bestTotal(selling, offers)
  const byShop = shopTotals(selling, offers)
  const open = selling.find((item) => item.id === openId)
  const nameOf = (item: SellItem) => found.get(item.printingId)?.card.name ?? `不明なカード（${item.cardId}）`
  const labelOf = (item: SellItem) => {
    const entry = found.get(item.printingId)
    return entry ? printingDisplayLabel(entry.printing) : item.printingId
  }

  function closeDetail() {
    setOpenId(null)
    setSellCount(null)
  }

  function closeSearch() {
    setIsSearchOpen(false)
    setPickedCard(null)
  }

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 p-3 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="font-display text-2xl font-extrabold italic text-primary">買取メモ</h1>
          <button type="button" onClick={() => setIsSearchOpen(true)} className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-white">
            <Plus className="size-4" />カードを追加
          </button>
        </div>

        {selling.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md bg-primary p-4 text-white">
              <p className="text-xs font-bold opacity-80">一番高いお店で売ると</p>
              <p className="font-display text-3xl font-extrabold" data-testid="best-total">{yen(best.total)}</p>
              <p className="text-xs opacity-80">
                {selling.reduce((sum, item) => sum + item.quantity, 0)}枚{best.missing > 0 && `・金額がまだ無いカード${best.missing}種類`}
              </p>
            </div>
            <section className={sectionClass} aria-label="お店ごとの合計">
              <h2 className={headingClass}>1つのお店にまとめて売ると</h2>
              {byShop.length === 0 && <p className="px-3 py-3 text-xs text-text-muted">カードを押して金額を入れると、ここで比べられます。</p>}
              <ol>
                {byShop.map((row) => (
                  <li key={row.shop} className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-1.5 last:border-b-0">
                    <span className="min-w-0 break-all text-sm text-text-main">{row.shop}</span>
                    <span className="shrink-0 text-right">
                      <span className="text-sm font-bold text-primary">{yen(row.total)}</span>
                      {row.missing > 0 && <span className="block text-xs text-text-muted">{row.missing}種類は金額なし</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}

        {selling.length === 0 && (
          <p className={`${sectionClass} px-3 py-8 text-center text-sm text-text-muted`}>売りたいカードはまだありません。「カードを追加」か、カードの詳細の「買取メモに追加」から登録できます。</p>
        )}

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {selling.map((item) => {
            const offer = bestOffer(offers, item.printingId)
            const entry = found.get(item.printingId)
            return (
              <li key={item.id}>
                <button type="button" onClick={() => setOpenId(item.id)} className={`${sectionClass} flex h-full w-full flex-col items-center gap-1 p-2 text-center hover:border-secondary`}>
                  <span className="relative block w-full">
                    <MemoCardImage image={entry?.printing.image} name={nameOf(item)} className="aspect-[63/88] w-full" />
                    <span className="absolute right-1 top-1 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-white">×{item.quantity}</span>
                  </span>
                  <span className="w-full truncate text-xs text-text-muted">{nameOf(item)}・{labelOf(item)}</span>
                  {offer ? (
                    <>
                      <span className="font-display text-xl font-extrabold text-primary">{yen(offer.price)}</span>
                      <span className="w-full break-all text-xs font-bold text-text-main">
                        {offer.tied[0].shop}{offer.tied.length > 1 && ` ほか${offer.tied.length - 1}店`}
                      </span>
                      <span className="text-xs text-text-muted">{checkedLabel(offer.tied[0].checkedAt)}</span>
                    </>
                  ) : (
                    <span className="py-2 text-xs text-text-muted">金額を入れる</span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>

        {sold.length > 0 && (
          <section className={sectionClass} aria-label="売却済み">
            <div className={`${headingClass} flex items-center justify-between gap-2`}>
              <h2>売却済み</h2>
              <button type="button" onClick={() => setIsClearOpen(true)} className={subButtonClass}>売却済みを消す</button>
            </div>
            <ul>
              {sold.map((item) => (
                <li key={item.id} className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
                  <input type="checkbox" checked onChange={() => void unsellItem(item.id)} aria-label={`${nameOf(item)}の売却済みを外す`} className="size-6 shrink-0 accent-[var(--color-success)]" />
                  <p className="min-w-0 flex-1 break-words text-sm text-text-muted line-through">{nameOf(item)}（{labelOf(item)}）×{item.quantity}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {shops.length > 0 && (
          <details className="text-sm text-text-muted">
            <summary className="cursor-pointer font-bold">覚えているお店（{shops.length}）</summary>
            <ul className="mt-2 flex flex-wrap gap-2">
              {shops.map((shop) => (
                <li key={shop}>
                  <button type="button" onClick={() => setDeletingShop(shop)} aria-label={`${shop}を消す`} className={`${subButtonClass} flex items-center gap-1.5`}>
                    <span className="break-all">{shop}</span>
                    <Trash2 className="size-3.5 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {open && (
        <Dialog ariaLabel="買取金額の比較" onClose={closeDetail}>
          <div className="flex flex-col gap-4 p-4 sm:p-6">
            <div className="flex gap-3 pr-8">
              <MemoCardImage image={found.get(open.printingId)?.printing.image} name={nameOf(open)} className="aspect-[63/88] w-24" />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-base font-bold text-text-main">{nameOf(open)}</p>
                <p className="text-xs text-text-muted">{open.cardId}・{labelOf(open)}・所持 {ownedCounts.find((row) => row.printingId === open.printingId)?.count ?? 0}</p>
                <p className="mt-1 text-xs text-text-muted">売る枚数</p>
                <Stepper value={open.quantity} min={1} max={99} onChange={(value) => void setSellQuantity(open.id, value)} label="売る枚数" />
              </div>
            </div>
            <OfferEditor key={open.id} item={open} offers={offers} shops={shops} />
            <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => {
                  void removeSellItems([open.id])
                  closeDetail()
                }}
                className={subButtonClass}
              >
                一覧から外す
              </button>
              <button
                type="button"
                onClick={() => {
                  if (open.quantity > 1) setSellCount(open.quantity)
                  else {
                    void sellItem(open.id, 1)
                    closeDetail()
                  }
                }}
                className={primaryButtonClass}
              >
                売却済みにする
              </button>
            </div>
            {sellCount !== null && (
              <div className="flex flex-wrap items-center justify-end gap-2 rounded-md bg-sky-light p-3 text-sm text-text-muted">
                売った枚数
                <Stepper value={Math.min(sellCount, open.quantity)} min={1} max={open.quantity} onChange={setSellCount} label="売った枚数" />
                <button
                  type="button"
                  onClick={() => {
                    void sellItem(open.id, sellCount)
                    closeDetail()
                  }}
                  className={primaryButtonClass}
                >
                  決定
                </button>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {isSearchOpen && (
        <Dialog ariaLabel="カードを追加" onClose={closeSearch}>
          <div className="flex flex-col gap-3 p-4">
            <h2 className="pr-8 text-base font-bold text-text-main">カードを追加</h2>
            {pickedCard ? (
              <>
                <div className="flex items-center gap-3">
                  <MemoCardImage image={pickedCard.printings[0]?.image} name={pickedCard.name} />
                  <div>
                    <p className="text-sm font-bold text-text-main">{pickedCard.name}</p>
                    <p className="text-xs text-text-muted">{pickedCard.id}</p>
                  </div>
                </div>
                <SellAddForm card={pickedCard} />
                <button type="button" onClick={() => setPickedCard(null)} className="self-start text-sm font-bold text-secondary hover:underline">別のカードを選ぶ</button>
              </>
            ) : (
              <CardSearch cards={data.cards} onPick={setPickedCard} />
            )}
          </div>
        </Dialog>
      )}

      {isClearOpen && (
        <ConfirmDialog
          message="売却済みの項目を消します。所持枚数はそのままです。"
          confirmLabel="消す"
          onCancel={() => setIsClearOpen(false)}
          onConfirm={() => {
            setIsClearOpen(false)
            void removeSellItems(sold.map((item) => item.id))
          }}
        />
      )}

      {deletingShop && (
        <ConfirmDialog
          message={`「${deletingShop}」と、このお店の買取金額を消します。`}
          confirmLabel="消す"
          tone="danger"
          onCancel={() => setDeletingShop(null)}
          onConfirm={() => {
            void removeShop(deletingShop)
            setDeletingShop(null)
          }}
        />
      )}
    </div>
  )
}
