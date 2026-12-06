// CONTENTS.md 5-07 画面：デッキ編成
// 今回作る範囲: デッキ名・メモの編集、チャンネルの変更、デッキ欄（10×5／5×10切替）、候補カード（検索・絞り込み・並べ替え）、
// ルールチェック、保存ボタン・状態表示・自動保存のオン/オフ、デッキコード・QR・テキストの書き出し、
// 並べ替えボタン（A/B）、表示切替（画像／テキスト／まとめ）、分析（Lv分布・色分布）、
// 書き出し時のルール違反確認ダイアログ。デッキ画像(PNG)の書き出しは次回以降。
// 自動保存・デッキ欄の向きの切替は設定画面（5-11）に正式に置き、ここでは設定値を読み込んで使うだけにしている
// かんたん追加（5-16）: 候補・デッキ内のカードを押すと先にこの軽い小窓を開き、「もっと詳しく」でカード詳細（5-03）へ進む
import { ArrowLeft, Save, Share2, Shuffle, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../hooks/useToast'
import { TYPE_LABEL } from '../lib/cardLabels'
import { db, type OwnedCountRow, type ProductMetaRow } from '../lib/db'
import { sortDeckCardsByLevel, sortDeckCardsByType } from '../lib/deckSort'
import { getDeck, saveDeck } from '../lib/decks'
import { DEFAULT_FILTER_STATE, buildFilterChips, countActiveConditions, filterCards, type FilterState } from '../lib/filter'
import { getImageUrl } from '../lib/images'
import { checkDeck, isCandidate, canAddCard } from '../lib/ruleCheck'
import { searchCards } from '../lib/search'
import { getSettings, type DeckOrientation } from '../lib/settings'
import { useSettings } from '../lib/settingsContext'
import { DEFAULT_SORT_OPTION, sortCards, sortOptionLabel, type SortOption } from '../lib/sort'
import type { Card, CardType } from '../types/card'
import type { Deck, DeckCardEntry } from '../types/deck'
import { AnalysisPanel } from '../components/AnalysisPanel'
import { CandidateCard } from '../components/CandidateCard'
import { CardDetailDialog, type DeckContext } from '../components/CardDetailDialog'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
import { ClassBadge } from '../components/ClassBadge'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DeckCardRow } from '../components/DeckCardRow'
import { DeckSlot } from '../components/DeckSlot'
import { DrawSimulatorDialog } from '../components/DrawSimulatorDialog'
import { ExportDeckDialog } from '../components/ExportDeckDialog'
import { FilterDialog } from '../components/FilterDialog'
import { MissingCardsPanel } from '../components/MissingCardsPanel'
import { QuickAddPanel } from '../components/QuickAddPanel'
import { RuleCheckPanel } from '../components/RuleCheckPanel'
import { Segmented } from '../components/Segmented'
import { SortDialog } from '../components/SortDialog'
import { Toast } from '../components/Toast'

const MAIN_DECK_SIZE = 50

type DeckDisplayMode = 'image' | 'text' | 'summary'

const DISPLAY_MODE_OPTIONS: { value: DeckDisplayMode; label: string }[] = [
  { value: 'image', label: '画像' },
  { value: 'text', label: 'テキスト' },
  { value: 'summary', label: 'まとめ' },
]

interface DeckRow {
  entry: DeckCardEntry
  card: Card
}

interface DeckRowGroup {
  type: CardType
  label: string
  rows: DeckRow[]
}

function copyLimitFor(card: Card): number {
  return card.irisOne ? 1 : 4
}

interface DeckEditScreenProps {
  deckId: string
  onBack: () => void
}

export function DeckEditScreen({ deckId, onBack }: DeckEditScreenProps) {
  const [deck, setDeck] = useState<Deck | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useState<OwnedCountRow[]>([])
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false)
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false)
  const [isExportConfirmOpen, setIsExportConfirmOpen] = useState(false)
  const [isDrawSimulatorOpen, setIsDrawSimulatorOpen] = useState(false)
  const [displayMode, setDisplayMode] = useState<DeckDisplayMode>('image')
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  /** 候補・デッキ内のカードを押したときに先に開く、かんたん追加（5-16）の対象 */
  const [quickAddCardId, setQuickAddCardId] = useState<string | null>(null)
  const [editingField, setEditingField] = useState<'name' | 'memo' | null>(null)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [filterState, setFilterState] = useState<FilterState>(DEFAULT_FILTER_STATE)
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  const [sortOption, setSortOption] = useState<SortOption>(DEFAULT_SORT_OPTION)
  const [isSortDialogOpen, setIsSortDialogOpen] = useState(false)
  const [highlightedCardIds, setHighlightedCardIds] = useState<string[]>([])
  const [channelImageUrl, setChannelImageUrl] = useState<string | null>(null)
  const [autoSave, setAutoSave] = useState(true)
  const [orientation, setOrientation] = useState<DeckOrientation>('10x5')
  const [isDirty, setIsDirty] = useState(false)
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false)
  const { message: toastMessage, showToast } = useToast()
  const { settings } = useSettings()

  useEffect(() => {
    void Promise.all([getDeck(deckId), db.cards.toArray(), db.productMeta.toArray(), db.ownedCounts.toArray()]).then(
      ([deckRow, cardRows, productRows, ownedRows]) => {
        setDeck(deckRow ?? null)
        setCards(cardRows)
        setProducts(productRows)
        setOwnedCounts(ownedRows)
      },
    )
  }, [deckId])

  useEffect(() => {
    void getSettings().then((settings) => {
      setAutoSave(settings.autoSaveDeck)
      setOrientation(settings.deckOrientation)
    })
  }, [])

  useEffect(() => {
    if (highlightedCardIds.length === 0) return
    const timer = setTimeout(() => setHighlightedCardIds([]), 2000)
    return () => clearTimeout(timer)
  }, [highlightedCardIds])

  const cardsById = useMemo(() => {
    const map = new Map<string, Card>()
    for (const card of cards) map.set(card.id, card)
    return map
  }, [cards])

  const productNameById = useMemo(() => {
    const map = new Map<string, ProductMetaRow>()
    for (const product of products) map.set(product.id, product)
    return map
  }, [products])

  const ownedCountByPrintingId = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of ownedCounts) map.set(row.printingId, row.count)
    return map
  }, [ownedCounts])

  const channels = useMemo(() => cards.filter((card) => card.type === 'channel'), [cards])
  const channel = deck?.channelId ? (cardsById.get(deck.channelId) ?? null) : null

  useEffect(() => {
    if (!channel) {
      setChannelImageUrl(null)
      return
    }
    let cancelled = false
    void getImageUrl(channel.printings[0].image, 'small').then((url) => {
      if (!cancelled) setChannelImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channel])

  const violations = useMemo(() => (deck ? checkDeck(deck, cards) : []), [deck, cards])
  const violatedCardIds = useMemo(() => new Set(violations.flatMap((v) => v.cardIds)), [violations])

  const deckCountByCardId = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of deck?.cards ?? []) map.set(entry.cardId, (map.get(entry.cardId) ?? 0) + entry.count)
    return map
  }, [deck])

  const totalCount = useMemo(() => (deck ? deck.cards.reduce((sum, entry) => sum + entry.count, 0) : 0), [deck])

  const slots = useMemo(() => {
    const flat: DeckCardEntry[] = []
    for (const entry of deck?.cards ?? []) {
      for (let i = 0; i < entry.count; i++) flat.push(entry)
    }
    const slotCount = Math.max(MAIN_DECK_SIZE, flat.length)
    return Array.from({ length: slotCount }, (_, index) => flat[index] ?? null)
  }, [deck])

  const textRows = useMemo(() => {
    const rows: DeckRow[] = []
    for (const entry of deck?.cards ?? []) {
      const card = cardsById.get(entry.cardId)
      if (card) rows.push({ entry, card })
    }
    return rows
  }, [deck, cardsById])

  const summaryGroups = useMemo(() => {
    const sorted = sortDeckCardsByType(deck?.cards ?? [], cardsById)
    const groups: DeckRowGroup[] = []
    for (const entry of sorted) {
      const card = cardsById.get(entry.cardId)
      if (!card) continue
      const last = groups[groups.length - 1]
      if (last && last.type === card.type) {
        last.rows.push({ entry, card })
      } else {
        groups.push({ type: card.type, label: TYPE_LABEL[card.type], rows: [{ entry, card }] })
      }
    }
    return groups
  }, [deck, cardsById])

  const candidateCards = useMemo(() => {
    const base = cards.filter((card) => isCandidate(channel, card))
    const searched = searchCards(base, searchKeyword)
    const filtered = filterCards(searched, filterState, ownedCountByPrintingId)
    return sortCards(filtered, sortOption, ownedCountByPrintingId)
  }, [cards, channel, ownedCountByPrintingId, searchKeyword, filterState, sortOption])

  const filterChips = useMemo(() => buildFilterChips(filterState, productNameById), [filterState, productNameById])
  const activeConditionCount = countActiveConditions(filterState)

  /** 自動保存がオンならその場で保存、オフなら画面上だけ更新して「未保存」にする */
  async function applyDeckChange(nextDeck: Deck) {
    if (autoSave) {
      await saveDeck(nextDeck)
      const saved = await getDeck(nextDeck.id)
      setDeck(saved ?? nextDeck)
      setIsDirty(false)
    } else {
      setDeck(nextDeck)
      setIsDirty(true)
    }
  }

  async function handleSaveClick() {
    if (!deck) return
    await saveDeck(deck)
    setIsDirty(false)
    showToast('保存しました')
  }

  function handleBackClick() {
    if (!autoSave && isDirty) {
      setIsLeaveConfirmOpen(true)
      return
    }
    onBack()
  }

  function handleExportClick() {
    if (violations.length > 0) {
      setIsExportConfirmOpen(true)
    } else {
      setIsExportDialogOpen(true)
    }
  }

  async function handleSort(order: 'type' | 'level') {
    if (!deck) return
    const nextCards = order === 'type' ? sortDeckCardsByType(deck.cards, cardsById) : sortDeckCardsByLevel(deck.cards, cardsById)
    await applyDeckChange({ ...deck, cards: nextCards })
  }

  async function updateEntryPrinting(cardId: string, printingId: string) {
    if (!deck) return
    const nextCards = deck.cards.map((entry) => (entry.cardId === cardId ? { ...entry, printingId } : entry))
    await applyDeckChange({ ...deck, cards: nextCards })
  }

  function handleOwnedCountChange(printingId: string, count: number) {
    setOwnedCounts((previous) => {
      const next = previous.filter((row) => row.printingId !== printingId)
      next.push({ printingId, count })
      return next
    })
  }

  async function setCardCount(card: Card, nextCount: number) {
    if (!deck) return
    const clamped = Math.max(0, nextCount)
    const existingIndex = deck.cards.findIndex((entry) => entry.cardId === card.id)
    let nextCards: DeckCardEntry[]
    if (existingIndex >= 0) {
      nextCards =
        clamped === 0
          ? deck.cards.filter((_, index) => index !== existingIndex)
          : deck.cards.map((entry, index) => (index === existingIndex ? { ...entry, count: clamped } : entry))
    } else if (clamped > 0) {
      nextCards = [...deck.cards, { cardId: card.id, printingId: card.printings[0].printingId, count: clamped }]
    } else {
      nextCards = deck.cards
    }
    await applyDeckChange({ ...deck, cards: nextCards })
  }

  function addOne(card: Card) {
    if (!deck || canAddCard(deck, card, cards)) return
    void setCardCount(card, (deckCountByCardId.get(card.id) ?? 0) + 1)
  }

  function removeOne(card: Card) {
    void setCardCount(card, (deckCountByCardId.get(card.id) ?? 0) - 1)
  }

  async function handleChannelSelect(channelId: string | null) {
    if (!deck) return
    setIsChannelDialogOpen(false)
    await applyDeckChange({ ...deck, channelId })
  }

  async function commitName(name: string) {
    setEditingField(null)
    if (!deck) return
    const trimmed = name.trim()
    if (trimmed && trimmed !== deck.name) await applyDeckChange({ ...deck, name: trimmed })
  }

  async function commitMemo(memo: string) {
    setEditingField(null)
    if (!deck) return
    if (memo !== deck.memo) await applyDeckChange({ ...deck, memo })
  }

  function deckContextFor(card: Card): DeckContext | undefined {
    if (!deck || card.type === 'channel') return undefined
    const currentEntry = deck.cards.find((entry) => entry.cardId === card.id)
    const currentCount = currentEntry?.count ?? 0
    const otherTotal = totalCount - currentCount
    const remainingCapacity = Math.max(0, MAIN_DECK_SIZE - otherTotal)
    const maxCount = isCandidate(channel, card) ? Math.min(copyLimitFor(card), remainingCapacity) : currentCount
    return {
      count: currentCount,
      limit: Math.max(maxCount, currentCount),
      onChange: (value) => void setCardCount(card, value),
      printingId: currentEntry?.printingId ?? null,
      onPrintingChange: (printingId) => void updateEntryPrinting(card.id, printingId),
    }
  }

  if (!deck) {
    return <p className="p-6 text-text-muted">読み込み中…</p>
  }

  const selectedCard = selectedCardId ? (cardsById.get(selectedCardId) ?? null) : null
  const quickAddCard = quickAddCardId ? (cardsById.get(quickAddCardId) ?? null) : null

  return (
    <div className="flex h-full flex-col bg-background sm:flex-row">
      <div className="flex min-h-0 flex-1 flex-col border-b border-border sm:w-3/5 sm:border-b-0 sm:border-r">
        <div className="flex flex-col gap-2 bg-primary px-3 py-2 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button type="button" onClick={handleBackClick} aria-label="デッキ一覧に戻る" className="flex size-8 items-center justify-center rounded-full hover:bg-white/10">
              <ArrowLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsChannelDialogOpen(true)}
              className="size-10 shrink-0 overflow-hidden rounded-[4%] border-2 border-white/60"
              style={{ aspectRatio: '63 / 88' }}
              aria-label="チャンネルを変える"
            >
              {channelImageUrl ? (
                <img src={channelImageUrl} alt={channel?.name ?? ''} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-white/10 text-[10px]">未選択</div>
              )}
            </button>

            {editingField === 'name' ? (
              <input
                autoFocus
                defaultValue={deck.name}
                onBlur={(e) => void commitName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitName((e.target as HTMLInputElement).value)
                  if (e.key === 'Escape') setEditingField(null)
                }}
                className="min-w-0 rounded border border-secondary bg-white px-2 py-1 text-sm font-bold text-text-main outline-none"
              />
            ) : (
              <button type="button" onClick={() => setEditingField('name')} className="text-left text-sm font-bold hover:underline">
                {deck.name}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <p className="font-display text-sm font-bold">
              {totalCount}
              <span className="text-xs font-normal text-white/70">/50</span>
            </p>
            <button
              type="button"
              onClick={() => void handleSort('type')}
              title="並べ替え：種類順"
              aria-label="並べ替え：種類順"
              className="flex size-8 items-center justify-center rounded-full text-xs font-bold hover:bg-white/10"
            >
              A
            </button>
            <button
              type="button"
              onClick={() => void handleSort('level')}
              title="並べ替え：Lv順"
              aria-label="並べ替え：Lv順"
              className="flex size-8 items-center justify-center rounded-full text-xs font-bold hover:bg-white/10"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => setIsDrawSimulatorOpen(true)}
              aria-label="試し引き"
              title="試し引き"
              className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
            >
              <Shuffle className="size-4" />
            </button>
            <button
              type="button"
              onClick={handleExportClick}
              aria-label="デッキの書き出し"
              className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
            >
              <Share2 className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleSaveClick()}
              aria-label="保存"
              title="保存"
              className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
            >
              <Save className="size-4" />
            </button>
          </div>
        </div>

        <div className="px-3 py-2">
          {editingField === 'memo' ? (
            <input
              autoFocus
              defaultValue={deck.memo}
              placeholder="メモ"
              onBlur={(e) => void commitMemo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitMemo((e.target as HTMLInputElement).value)
                if (e.key === 'Escape') setEditingField(null)
              }}
              className="w-full rounded border border-secondary px-2 py-1 text-sm text-text-main outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingField('memo')}
              className="w-full text-left text-sm text-text-muted hover:underline"
            >
              {deck.memo || 'メモを追加'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
          <div className="flex items-center gap-3">
            <RuleCheckPanel violations={violations} onHighlightCards={setHighlightedCardIds} />
            <span className={`text-xs font-bold ${isDirty ? 'text-warning' : 'text-text-muted'}`}>
              {isDirty ? '未保存の変更あり' : '保存済み'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Segmented value={displayMode} options={DISPLAY_MODE_OPTIONS} onChange={setDisplayMode} />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {displayMode === 'image' && (
            <div className={`grid gap-2 ${orientation === '10x5' ? 'grid-cols-10' : 'grid-cols-5'}`}>
              {slots.map((entry, index) => {
                const card = entry ? (cardsById.get(entry.cardId) ?? null) : null
                return (
                  <DeckSlot
                    key={index}
                    card={card}
                    printingImage={entry ? (card?.printings.find((p) => p.printingId === entry.printingId)?.image ?? entry.printingId) : undefined}
                    slotNumber={index + 1}
                    hasViolation={card ? violatedCardIds.has(card.id) : false}
                    highlighted={card ? highlightedCardIds.includes(card.id) : false}
                    onClick={card ? () => setQuickAddCardId(card.id) : undefined}
                    onRemoveOne={card ? () => removeOne(card) : undefined}
                  />
                )
              })}
            </div>
          )}

          {displayMode === 'text' &&
            (textRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-text-muted">カードがまだありません</p>
            ) : (
              <div className="rounded-md border border-border">
                {textRows.map(({ entry, card }) => (
                  <DeckCardRow
                    key={entry.cardId}
                    card={card}
                    count={entry.count}
                    hasViolation={violatedCardIds.has(card.id)}
                    highlighted={highlightedCardIds.includes(card.id)}
                    onClick={() => setQuickAddCardId(card.id)}
                  />
                ))}
              </div>
            ))}

          {displayMode === 'summary' &&
            (summaryGroups.length === 0 ? (
              <p className="py-8 text-center text-sm text-text-muted">カードがまだありません</p>
            ) : (
              <div className="flex flex-col gap-3">
                {summaryGroups.map((group) => (
                  <div key={group.type} className="rounded-md border border-border">
                    <div className="border-b border-border bg-sky-light px-3 py-1.5 text-xs font-bold text-text-muted">
                      {group.label}（{group.rows.reduce((sum, row) => sum + row.entry.count, 0)}枚）
                    </div>
                    {group.rows.map(({ entry, card }) => (
                      <DeckCardRow
                        key={entry.cardId}
                        card={card}
                        count={entry.count}
                        hasViolation={violatedCardIds.has(card.id)}
                        highlighted={highlightedCardIds.includes(card.id)}
                        onClick={() => setQuickAddCardId(card.id)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            ))}

          <div className="mt-3">
            <AnalysisPanel cards={deck.cards} cardsById={cardsById} channel={channel} />
          </div>

          {settings.showOwnedCount && (
            <div className="mt-3">
              <MissingCardsPanel
                cards={deck.cards}
                cardsById={cardsById}
                ownedCountByPrintingId={ownedCountByPrintingId}
                onSelectCard={setSelectedCardId}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col sm:w-2/5">
        <div className="border-b border-border p-3">
          <input
            type="text"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="名前・効果・タグで検索"
            className="w-full rounded-md border border-border px-3 py-2 text-sm outline-none focus:border-secondary"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {channel && <ClassBadge cardClass={channel.class} />}
            <button
              type="button"
              onClick={() => setIsFilterDialogOpen(true)}
              className="shrink-0 whitespace-nowrap rounded-full border border-border px-3 py-1 text-xs font-bold text-text-main hover:border-secondary"
            >
              絞り込み{activeConditionCount > 0 ? `（${activeConditionCount}）` : ''}
            </button>
            <button
              type="button"
              onClick={() => setIsSortDialogOpen(true)}
              className="shrink-0 whitespace-nowrap rounded-full border border-border px-3 py-1 text-xs font-bold text-text-main hover:border-secondary"
            >
              並べ替え：{sortOptionLabel(sortOption)}
            </button>
          </div>

          {filterChips.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {filterChips.map((chip) => (
                <span
                  key={chip.text}
                  className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-xs font-bold text-text-main"
                >
                  {chip.text}
                  <button
                    type="button"
                    onClick={() => setFilterState((prev) => chip.clear(prev))}
                    aria-label={`${chip.text}の条件を解除`}
                    className="text-text-muted hover:text-text-main"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => setFilterState(DEFAULT_FILTER_STATE)}
                className="text-xs font-bold text-secondary hover:underline"
              >
                すべて解除
              </button>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {candidateCards.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-text-muted">
              <p>{channel ? '条件に合うカードがありません' : '先にチャンネルを選んでください'}</p>
              {channel && (searchKeyword || activeConditionCount > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('')
                    setFilterState(DEFAULT_FILTER_STATE)
                  }}
                  className="rounded-full border border-primary px-4 py-1.5 text-sm font-bold text-primary"
                >
                  条件を解除
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}>
              {candidateCards.map((card) => {
                const reason = canAddCard(deck, card, cards)
                return (
                  <CandidateCard
                    key={card.id}
                    card={card}
                    printingImage={card.printings[0].image}
                    deckCount={deckCountByCardId.get(card.id) ?? 0}
                    copyLimit={copyLimitFor(card)}
                    disabled={reason !== null}
                    onClick={() => setQuickAddCardId(card.id)}
                    onAddOne={() => addOne(card)}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>

      {isChannelDialogOpen && (
        <ChannelSelectDialog
          channels={channels}
          onSelect={handleChannelSelect}
          onViewDetail={(cardId) => setSelectedCardId(cardId)}
          onClose={() => setIsChannelDialogOpen(false)}
        />
      )}

      {isSortDialogOpen && (
        <SortDialog
          value={sortOption}
          onApply={(option) => {
            setSortOption(option)
            setIsSortDialogOpen(false)
          }}
          onClose={() => setIsSortDialogOpen(false)}
        />
      )}

      {isFilterDialogOpen && (
        <FilterDialog
          value={filterState}
          allCards={cards}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onApply={(filter) => {
            setFilterState(filter)
            setIsFilterDialogOpen(false)
          }}
          onClose={() => setIsFilterDialogOpen(false)}
        />
      )}

      {quickAddCard && (
        <QuickAddPanel
          card={quickAddCard}
          orderedCards={candidateCards}
          deckContext={deckContextFor(quickAddCard) ?? { count: 0, limit: 0, onChange: () => {}, printingId: null, onPrintingChange: () => {} }}
          onSelectCard={setQuickAddCardId}
          onMoreDetail={() => {
            setSelectedCardId(quickAddCard.id)
            setQuickAddCardId(null)
          }}
          onClose={() => setQuickAddCardId(null)}
        />
      )}

      {selectedCard && (
        <CardDetailDialog
          card={selectedCard}
          orderedCards={selectedCard.type === 'channel' ? channels : candidateCards}
          cardsById={cardsById}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onOwnedCountChange={handleOwnedCountChange}
          onSelectCard={setSelectedCardId}
          onTagClick={() => {}}
          onClose={() => setSelectedCardId(null)}
          deckContext={deckContextFor(selectedCard)}
          onMistakeNoteSaved={showToast}
          onChangeNoteSaved={showToast}
        />
      )}

      {isExportDialogOpen && (
        <ExportDeckDialog
          deck={deck}
          channel={channel}
          cardsById={cardsById}
          onCopy={showToast}
          onClose={() => setIsExportDialogOpen(false)}
        />
      )}

      {isDrawSimulatorOpen && (
        <DrawSimulatorDialog
          cards={deck.cards}
          cardsById={cardsById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onSelectCard={setSelectedCardId}
          onClose={() => setIsDrawSimulatorOpen(false)}
        />
      )}

      {isLeaveConfirmOpen && (
        <ConfirmDialog
          message="保存していない変更があります。保存せずに移動しますか？"
          confirmLabel="移動する"
          tone="danger"
          onConfirm={onBack}
          onCancel={() => setIsLeaveConfirmOpen(false)}
        />
      )}

      {isExportConfirmOpen && (
        <ConfirmDialog
          message="ルール違反があります。このまま書き出しますか？"
          confirmLabel="書き出す"
          onConfirm={() => {
            setIsExportConfirmOpen(false)
            setIsExportDialogOpen(true)
          }}
          onCancel={() => setIsExportConfirmOpen(false)}
        />
      )}

      <Toast message={toastMessage} />
    </div>
  )
}
