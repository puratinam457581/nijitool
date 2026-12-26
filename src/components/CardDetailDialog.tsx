// CONTENTS.md 5-03 ダイアログ：カード詳細
import { ChevronLeft, ChevronRight, Heart } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { getAdjacentCard } from '../lib/cardNavigation'
import { cardAspectRatio, printingDisplayLabel, TYPE_LABEL } from '../lib/cardLabels'
import { getImageUrl } from '../lib/images'
import { addChangeNote } from '../lib/changeNotes'
import { setCardFavorite, useFavoritePrintingIds } from '../lib/favorites'
import { addMistakeNote } from '../lib/mistakeNotes'
import { setOwnedCount } from '../lib/ownedCounts'
import { useSettings } from '../lib/settingsContext'
import type { ProductMetaRow } from '../lib/db'
import type { Card } from '../types/card'
import { CardThumbnail } from './CardThumbnail'
import { ClassBadge } from './ClassBadge'
import { ColorDots } from './ColorDots'
import { Dialog } from './Dialog'
import { EffectText } from './EffectText'
import { Rarity } from './Rarity'
import { SellAddForm } from './SellAddForm'
import { ShoppingAddForm } from './ShoppingAddForm'
import { Stepper } from './Stepper'

/** デッキ編成から開いたときだけ渡す。デッキ内の枚数の増減・印刷違いの反映用 */
export interface DeckContext {
  /** 省略時は「デッキ内」の枚数欄（＋／－）を表示しない（チャンネルカードなど、枚数の概念が無いカード用） */
  countControl?: {
    count: number
    limit: number
    /** printingIdを渡すと、0枚→1枚以上にする新規追加時にその印刷違いで登録する */
    onChange: (count: number, printingId?: string) => void
  }
  /** このデッキで使っている印刷違い。デッキに入っていなければ null */
  printingId: string | null
  onPrintingChange: (printingId: string) => void
}

interface CardDetailDialogProps {
  card: Card
  orderedCards: Card[]
  cardsById: Map<string, Card>
  productNameById: Map<string, ProductMetaRow>
  ownedCountByPrintingId: Map<string, number>
  onOwnedCountChange: (printingId: string, count: number) => void
  onSelectCard: (cardId: string) => void
  onTagClick: (tag: string) => void
  /** 効果テキスト中の「#タグ名」をボタンにするための、実在するタグ名の一覧。省略時はボタン化しない */
  knownTags?: Set<string>
  /** 効果テキスト中のライバー名をボタンにするための、実在するライバー名の一覧。省略時はボタン化しない */
  knownLiverNames?: Set<string>
  onLiverNameClick?: (name: string) => void
  onClose: () => void
  deckContext?: DeckContext
  /** 最初に表示するイラスト（お気に入りで絞り込んだとき用）。デッキで使っている印刷違いがあればそちらを優先する */
  initialPrintingId?: string
  /** 誤りメモを保存したときに呼ぶ（トースト表示用）。省略可 */
  onMistakeNoteSaved?: (message: string) => void
  /** 変更メモを保存したときに呼ぶ（トースト表示用）。省略可 */
  onChangeNoteSaved?: (message: string) => void
}

export function CardDetailDialog({
  card,
  orderedCards,
  cardsById,
  productNameById,
  ownedCountByPrintingId,
  onOwnedCountChange,
  onSelectCard,
  onTagClick,
  knownTags,
  knownLiverNames,
  onLiverNameClick,
  onClose,
  deckContext,
  initialPrintingId,
  onMistakeNoteSaved,
  onChangeNoteSaved,
}: CardDetailDialogProps) {
  const { settings } = useSettings()
  const [selectedPrintingId, setSelectedPrintingId] = useState(
    deckContext?.printingId ?? initialPrintingId ?? card.printings[0].printingId,
  )
  const favoritePrintingIds = useFavoritePrintingIds()
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [isMistakeNoteOpen, setIsMistakeNoteOpen] = useState(false)
  const [mistakeMemo, setMistakeMemo] = useState('')
  const [isChangeNoteOpen, setIsChangeNoteOpen] = useState(false)
  const [changeMemo, setChangeMemo] = useState('')

  useEffect(() => {
    setSelectedPrintingId(deckContext?.printingId ?? initialPrintingId ?? card.printings[0].printingId)
    setIsMistakeNoteOpen(false)
    setMistakeMemo('')
    setIsChangeNoteOpen(false)
    setChangeMemo('')
  }, [card.id, deckContext?.printingId])

  async function handleSaveMistakeNote() {
    const memo = mistakeMemo.trim()
    if (!memo) return
    await addMistakeNote(card.id, memo)
    setIsMistakeNoteOpen(false)
    setMistakeMemo('')
    onMistakeNoteSaved?.('メモを保存しました')
  }

  async function handleSaveChangeNote() {
    const memo = changeMemo.trim()
    if (!memo) return
    await addChangeNote(card.id, memo)
    setIsChangeNoteOpen(false)
    setChangeMemo('')
    onChangeNoteSaved?.('変更メモを保存しました')
  }

  const selectedPrinting = card.printings.find((p) => p.printingId === selectedPrintingId) ?? card.printings[0]

  useEffect(() => {
    let cancelled = false
    setImageUrl(null)
    void getImageUrl(selectedPrinting.image, 'large').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [selectedPrinting.image])

  const isFavorite = favoritePrintingIds.has(selectedPrinting.printingId)

  const prevCard = getAdjacentCard(orderedCards, card.id, 'prev')
  const nextCard = getAdjacentCard(orderedCards, card.id, 'next')

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft' && prevCard) onSelectCard(prevCard.id)
      if (event.key === 'ArrowRight' && nextCard) onSelectCard(nextCard.id)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [prevCard, nextCard, onSelectCard])

  function sumOwned(target: Card): number {
    return target.printings.reduce((sum, printing) => sum + (ownedCountByPrintingId.get(printing.printingId) ?? 0), 0)
  }

  const totalOwned = sumOwned(card)
  // relatedLivers はカード番号ではなくライバーの「名前」を持つため（docs/仕様_カードデータ.md）、
  // カード番号で引く cardsById ではなく、ライバー名で引けるこちらのMapを使う。
  // 同じ名前のライバーカードは複数枚（パラレル等）あり得るため、名前ごとに配列で持つ
  const cardsByLiverName = useMemo(() => {
    const map = new Map<string, Card[]>()
    for (const candidate of cardsById.values()) {
      if (candidate.type !== 'liver') continue
      const list = map.get(candidate.name)
      if (list) list.push(candidate)
      else map.set(candidate.name, [candidate])
    }
    return map
  }, [cardsById])
  const relatedCardIds = new Set<string>()
  const relatedCards = card.relatedLivers
    .flatMap((name) => cardsByLiverName.get(name) ?? [])
    .filter((c) => {
      if (c.id === card.id || relatedCardIds.has(c.id)) return false
      relatedCardIds.add(c.id)
      return true
    })
  const productNames = card.products.map((id) => productNameById.get(id)?.name ?? id).join('、')

  return (
    <Dialog ariaLabel={`${card.name}のカード詳細`} onClose={onClose} maxWidthPx={880}>
      <div className="flex flex-col gap-6 p-6 sm:flex-row">
        <div className="flex flex-col items-center gap-3 sm:w-[280px] sm:shrink-0">
          <div
            className="relative w-full overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)]"
            style={{ aspectRatio: cardAspectRatio(card.type) }}
          >
            {imageUrl ? (
              <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-sky-light text-sm text-text-muted">
                画像なし
              </div>
            )}
          </div>

          {card.printings.length > 1 && (
            <div className="flex flex-wrap justify-center gap-2">
              {card.printings.map((printing) => (
                <button
                  key={printing.printingId}
                  type="button"
                  onClick={() => {
                    setSelectedPrintingId(printing.printingId)
                    if (deckContext?.printingId) deckContext.onPrintingChange(printing.printingId)
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    printing.printingId === selectedPrintingId
                      ? 'border-primary bg-primary text-white'
                      : 'border-border text-text-muted'
                  }`}
                >
                  <Rarity rarity={printingDisplayLabel(printing)} />
                </button>
              ))}
            </div>
          )}

          <div className="flex w-full items-center justify-between">
            <button
              type="button"
              disabled={!prevCard}
              onClick={() => prevCard && onSelectCard(prevCard.id)}
              aria-label="前のカード"
              className="flex size-10 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              disabled={!nextCard}
              onClick={() => nextCard && onSelectCard(nextCard.id)}
              aria-label="次のカード"
              className="flex size-10 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          {/* 右上の閉じるボタンと重ならないよう、右に余白を取る */}
          <div className="flex items-start justify-between gap-2 pr-10">
            <h2 className="min-w-0 text-xl font-bold text-text-main">{card.name}</h2>
            <button
              type="button"
              onClick={() => void setCardFavorite(selectedPrinting.printingId, !isFavorite)}
              aria-pressed={isFavorite}
              aria-label="このイラストをお気に入りにする"
              title={isFavorite ? 'お気に入りから外す' : 'このイラストをお気に入りにする'}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-sky-light ${isFavorite ? 'text-error' : 'text-text-muted'}`}
            >
              <Heart className="size-5" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          </div>

          {settings.showCheckMark && card.check?.uncertain && (
            <div className="mt-2 flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-xs text-text-main">
              <span className="shrink-0 rounded-full bg-warning px-2 py-0.5 font-bold text-white">
                データ要確認
              </span>
              {card.check.memo && <span className="text-text-muted">{card.check.memo}</span>}
            </div>
          )}

          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <DetailRow label="種類">{TYPE_LABEL[card.type]}</DetailRow>
            {card.classes.length > 0 && (
              <DetailRow label="クラス">
                <ClassBadge classes={card.classes} />
              </DetailRow>
            )}
            {card.level !== undefined && <DetailRow label="Lv">{`Lv${card.level}`}</DetailRow>}
            {card.power !== undefined && <DetailRow label="パワー">{card.power.toLocaleString()}</DetailRow>}
            <DetailRow label="色">
              <ColorDots colors={card.colors} size="lg" />
            </DetailRow>
            {card.tags.length > 0 && (
              <DetailRow label="タグ">
                <div className="flex flex-wrap gap-1.5">
                  {card.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onTagClick(tag)}
                      className="rounded-full border border-secondary px-2 py-0.5 text-xs font-bold text-secondary hover:bg-sky-light"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </DetailRow>
            )}
            {card.limited && (
              <DetailRow label="限定">
                {card.limited.kind === 'name'
                  ? `あり（${cardsById.get(card.limited.value)?.name ?? card.limited.value}限定）`
                  : `あり（#${card.limited.value}限定）`}
              </DetailRow>
            )}
            {card.irisOne && <DetailRow label="IRIS ONE">あり</DetailRow>}
            {card.keywords.length > 0 && <DetailRow label="キーワード能力">{card.keywords.join('、')}</DetailRow>}
          </dl>

          <div className="mt-4">
            <EffectText
              text={card.text}
              knownTags={knownTags}
              onTagClick={onTagClick}
              knownLiverNames={knownLiverNames}
              onLiverNameClick={onLiverNameClick}
            />
          </div>

          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <DetailRow label="カード番号">{card.id}</DetailRow>
            <DetailRow label="レアリティ">
              <Rarity rarity={printingDisplayLabel(selectedPrinting)} />
            </DetailRow>
            <DetailRow label="収録商品">{productNames}</DetailRow>
          </dl>

          {settings.showOwnedCount && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-text-muted">所持枚数</h3>
              <div className="mt-2 flex flex-col gap-2">
                {card.printings.map((printing) => (
                  <div key={printing.printingId} className="flex items-center justify-between">
                    <span className="text-sm text-text-main">
                      <Rarity rarity={printingDisplayLabel(printing)} />
                    </span>
                    <Stepper
                      label={printingDisplayLabel(printing)}
                      value={ownedCountByPrintingId.get(printing.printingId) ?? 0}
                      onChange={(value) => {
                        onOwnedCountChange(printing.printingId, value)
                        void setOwnedCount(printing.printingId, value)
                      }}
                    />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-right font-display font-bold text-primary">合計 ×{totalOwned}</p>
            </div>
          )}

          {card.type !== 'color' && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="mb-2 text-sm font-bold text-text-muted">買い物メモ</h3>
              <ShoppingAddForm key={selectedPrinting.printingId} card={card} initialPrintingId={selectedPrinting.printingId} />
            </div>
          )}

          {card.type !== 'color' && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="mb-2 text-sm font-bold text-text-muted">買取メモ</h3>
              <SellAddForm key={selectedPrinting.printingId} card={card} initialPrintingId={selectedPrinting.printingId} />
            </div>
          )}

          {deckContext?.countControl && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-text-muted">デッキ内</h3>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm text-text-main">このデッキに入れる枚数</span>
                <Stepper
                  label="デッキ内"
                  value={deckContext.countControl.count}
                  max={deckContext.countControl.limit}
                  onChange={deckContext.countControl.onChange}
                />
              </div>
              <p className="mt-2 text-right font-display font-bold text-primary">
                {deckContext.countControl.count}/{deckContext.countControl.limit}
              </p>
            </div>
          )}

          {relatedCards.length > 0 && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-text-muted">関連カード</h3>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
                {relatedCards.map((relatedCard) => (
                  <CardThumbnail
                    key={relatedCard.id}
                    card={relatedCard}
                    printing={relatedCard.printings[0]}
                    ownedCount={sumOwned(relatedCard)}
                    onClick={() => onSelectCard(relatedCard.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {settings.showMistakeNote && (
          <div className="mt-6 border-t border-border pt-4">
            {isMistakeNoteOpen ? (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-text-muted" htmlFor="mistake-memo">
                  誤りをメモ
                </label>
                <textarea
                  id="mistake-memo"
                  autoFocus
                  value={mistakeMemo}
                  onChange={(event) => setMistakeMemo(event.target.value)}
                  placeholder="データの誤りに気づいたら、ここに書いておけます"
                  rows={2}
                  className="w-full rounded-md border border-border px-3 py-2 text-sm text-text-main outline-none focus:border-secondary"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMistakeNoteOpen(false)
                      setMistakeMemo('')
                    }}
                    className="rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveMistakeNote()}
                    disabled={!mistakeMemo.trim()}
                    className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    保存
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsMistakeNoteOpen(true)}
                className="text-sm font-bold text-secondary hover:underline"
              >
                誤りをメモ
              </button>
            )}
          </div>
          )}

          <div className="mt-6 border-t border-border pt-4">
            {isChangeNoteOpen ? (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-text-muted" htmlFor="change-memo">
                  変更メモ
                </label>
                <textarea
                  id="change-memo"
                  autoFocus
                  value={changeMemo}
                  onChange={(event) => setChangeMemo(event.target.value)}
                  placeholder="カードデータが変わったとき、変更内容をここに書いておけます"
                  rows={2}
                  className="w-full rounded-md border border-border px-3 py-2 text-sm text-text-main outline-none focus:border-secondary"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsChangeNoteOpen(false)
                      setChangeMemo('')
                    }}
                    className="rounded-full border border-border px-4 py-2 text-xs font-bold text-text-main hover:border-secondary"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveChangeNote()}
                    disabled={!changeMemo.trim()}
                    className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    保存
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsChangeNoteOpen(true)}
                className="text-sm font-bold text-secondary hover:underline"
              >
                変更メモ
              </button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <dt className="w-24 shrink-0 text-text-muted">{label}</dt>
      <dd className="text-text-main">{children}</dd>
    </div>
  )
}
