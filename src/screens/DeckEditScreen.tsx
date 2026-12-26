// CONTENTS.md 5-07 画面：デッキ編成
// 今回作る範囲: デッキ名・メモの編集、チャンネルの変更、デッキ欄（10×5／5×10切替）、候補カード（検索・絞り込み・並べ替え）、
// ルールチェック、保存ボタン・状態表示・自動保存のオン/オフ、デッキコード・QR・テキストの書き出し、
// 表示切替（画像／まとめ）、分析（カード種別の枚数・Lv分布・色分布・メインデッキの並べ替え）、
// 書き出し時のルール違反確認ダイアログ。デッキ画像(PNG)の書き出しは次回以降。
// 自動保存・デッキ欄の向きの切替は設定画面（5-11）に正式に置き、ここでは設定値を読み込んで使うだけにしている
// かんたん追加（5-16）: 候補・デッキ内のカードを押すと先にこの軽い小窓を開き、「もっと詳しく」でカード詳細（5-03）へ進む
//
// 2026-12-07: レイアウトを「デッキ欄」「分析」の2カラム＋画面下部に固定した候補カード欄、の3ゾーン構成に変更。
// PCでは左（デッキ欄）・右（分析）を並べて表示し、スマホ幅ではタブ（デッキ／分析）で切り替える。
// 候補カード欄（横一列スクロール）と検索・絞り込み・並べ替えは、タブ・画面幅に関係なく常に画面下部に固定表示する。
// メモ・表示切替・ルール違反・保存状態・所持数が足りないカード一覧は「分析」側に移し、デッキ欄はカード表示だけにした。
import { ArrowLeft, ArrowUpDown, Save, Share2, ShoppingCart, Shuffle, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { useToast } from '../hooks/useToast'
import { TYPE_LABEL } from '../lib/cardLabels'
import { preferredPrinting, useFavoritePrintingIds } from '../lib/favorites'
import { db, type ProductMetaRow } from '../lib/db'
import { sortDeckCardsByLevel, sortDeckCardsByLevelDesc, sortDeckCardsByType } from '../lib/deckSort'
import { getDeck, saveDeck } from '../lib/decks'
import { DEFAULT_FILTER_STATE, countActiveConditions, filterCards, type FilterState } from '../lib/filter'
import { getImageUrl } from '../lib/images'
import { checkDeck, isCandidate, canAddCard } from '../lib/ruleCheck'
import { battleStatus } from '../lib/battle/definition'
import { deckProblems } from '../lib/battle/state'
import { searchCards } from '../lib/search'
import { ShortfallDialog } from '../components/ShortfallDialog'
import { addDeckShortfall, createMemo, deckShortfall, rememberMemo } from '../lib/shoppingList'
import { getSettings, type DeckOrientation } from '../lib/settings'
import { ownedMarks } from '../lib/deckAnalysis'
import { useSettings } from '../lib/settingsContext'
import { DEFAULT_SORT_OPTION, sortCards, type SortOption } from '../lib/sort'
import type { Card, CardType } from '../types/card'
import type { Deck, DeckCardEntry } from '../types/deck'
import { AnalysisPanel, type DeckSortOrder } from '../components/AnalysisPanel'
import { CandidateCard } from '../components/CandidateCard'
import { CardDetailDialog, type DeckContext } from '../components/CardDetailDialog'
import { ChannelSelectDialog } from '../components/ChannelSelectDialog'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DeckCardRow } from '../components/DeckCardRow'
import { DeckSlot, OwnedMarkIcon, OWNED_MARK_LABEL } from '../components/DeckSlot'
import { DrawSimulatorDialog } from '../components/DrawSimulatorDialog'
import { ExportDeckDialog } from '../components/ExportDeckDialog'
import { FilterDialog } from '../components/FilterDialog'
import { QuickAddPanel } from '../components/QuickAddPanel'
import { RuleCheckPanel } from '../components/RuleCheckPanel'
import { Segmented } from '../components/Segmented'
import { SortDialog } from '../components/SortDialog'
import { Toast } from '../components/Toast'
import { useOwnedCounts } from '../lib/ownedCounts'

const MAIN_DECK_SIZE = 50

type DeckDisplayMode = 'image' | 'summary'
type MobileTab = 'deck' | 'analysis'

const DISPLAY_MODE_OPTIONS: { value: DeckDisplayMode; label: string }[] = [
  { value: 'image', label: '画像' },
  { value: 'summary', label: 'まとめ' },
]

const MOBILE_TAB_OPTIONS: { value: MobileTab; label: string }[] = [
  { value: 'deck', label: 'デッキ' },
  { value: 'analysis', label: '分析' },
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

const playableInBattle = (card: Card) => ['none', 'ready'].includes(battleStatus(card))

interface DeckEditScreenProps {
  deckId: string
  onBack: () => void
}

export function DeckEditScreen({ deckId, onBack }: DeckEditScreenProps) {
  const [deck, setDeck] = useState<Deck | null>(null)
  const savedDeck = useRef<Deck | undefined>(undefined)
  const saveQueue = useRef(Promise.resolve())
  const [cards, setCards] = useState<Card[]>([])
  const [battleOnly, setBattleOnly] = useState(false)
  const favoritePrintingIds = useFavoritePrintingIds()
  const [products, setProducts] = useState<ProductMetaRow[]>([])
  const [ownedCounts, setOwnedCounts] = useOwnedCounts()
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false)
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false)
  const [isExportConfirmOpen, setIsExportConfirmOpen] = useState(false)
  const [pendingShortfall, setPendingShortfall] = useState<{ cardId: string; count: number }[] | null>(null)
  const [isDrawSimulatorOpen, setIsDrawSimulatorOpen] = useState(false)
  const [displayMode, setDisplayMode] = useState<DeckDisplayMode>('image')
  const [mobileTab, setMobileTab] = useState<MobileTab>('deck')
  const [deckSortOrder, setDeckSortOrder] = useState<DeckSortOrder>('type')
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
  const { settings } = useSettings()
  const [isDirty, setIsDirty] = useState(false)
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false)
  const { message: toastMessage, showToast } = useToast()

  useEffect(() => {
    void Promise.all([getDeck(deckId), db.cards.toArray(), db.productMeta.toArray()]).then(
      ([deckRow, cardRows, productRows]) => {
        savedDeck.current = deckRow
        setDeck(deckRow ?? null)
        setCards(cardRows)
        setProducts(productRows)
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

  const channels = useMemo(() => cards.filter((card) => card.type === 'channel' && (!battleOnly || playableInBattle(card))), [cards, battleOnly])
  const channel = deck?.channelId ? (cardsById.get(deck.channelId) ?? null) : null
  const channelPrinting = channel
    ? channel.printings.find((p) => p.printingId === deck?.channelPrintingId) ?? channel.printings[0]
    : null

  useEffect(() => {
    if (!channelPrinting) {
      setChannelImageUrl(null)
      return
    }
    let cancelled = false
    void getImageUrl(channelPrinting.image, 'small').then((url) => {
      if (!cancelled) setChannelImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [channelPrinting])

  // チャンネルが決まったら、絞り込みのクラスをそのクラス（2つ以上ならその全部）を選択した見た目にする（候補の絞り込みはisCandidateで既に同じクラスに限られているため、実際の表示内容は変わらない）
  useEffect(() => {
    if (!channel) return
    setFilterState((previous) =>
      previous.classes.length === channel.classes.length && previous.classes.every((c) => channel.classes.includes(c))
        ? previous
        : { ...previous, classes: channel.classes },
    )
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

  const marks = useMemo(
    () => (settings.showOwnedCount ? ownedMarks(slots.filter((entry) => entry !== null), cardsById, ownedCountByPrintingId) : []),
    [settings.showOwnedCount, slots, cardsById, ownedCountByPrintingId],
  )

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
    const base = cards.filter((card) => isCandidate(channel, card) && (!battleOnly || playableInBattle(card)))
    const searched = searchCards(base, searchKeyword)
    const filtered = filterCards(searched, filterState, ownedCountByPrintingId, favoritePrintingIds)
    return sortCards(filtered, sortOption, settings.secondarySortCriterion, ownedCountByPrintingId)
  }, [cards, channel, ownedCountByPrintingId, searchKeyword, filterState, sortOption, settings.secondarySortCriterion, battleOnly, favoritePrintingIds])

  const activeConditionCount = countActiveConditions(filterState)

  async function saveCurrentDeck(nextDeck: Deck) {
    const save = saveQueue.current.then(async () => {
      const previous = savedDeck.current
      const draft = previous && previous.id !== nextDeck.id
        ? { ...nextDeck, id: previous.id, name: previous.name, createdAt: previous.createdAt }
        : nextDeck
      const saved = await saveDeck(draft, previous)
      savedDeck.current = saved
      setDeck(saved)
      setIsDirty(false)
      return saved.id !== draft.id
    })
    saveQueue.current = save.then(() => {}, () => {})
    return save
  }

  /** 自動保存がオンならその場で保存、オフなら画面上だけ更新して「未保存」にする */
  async function applyDeckChange(nextDeck: Deck) {
    if (autoSave) {
      if (await saveCurrentDeck(nextDeck)) showToast('編集中の内容は別のデッキとして保存しました')
    } else {
      setDeck(nextDeck)
      setIsDirty(true)
    }
  }

  async function handleSaveClick() {
    if (!deck) return
    const copied = await saveCurrentDeck(deck)
    showToast(copied ? '編集中の内容は別のデッキとして保存しました' : '保存しました')
  }

  function handleBackClick() {
    if (!autoSave && isDirty) {
      setIsLeaveConfirmOpen(true)
      return
    }
    onBack()
  }

  async function handleAddShortfall() {
    if (!deck) return
    const owned = new Map((await db.ownedCounts.toArray()).map((row) => [row.printingId, row.count]))
    const shortfall = deckShortfall(deck.cards, deck.channelId, cardsById, owned)
    if (shortfall.length === 0) showToast('足りないカードはありません')
    else setPendingShortfall(shortfall)
  }

  async function handlePickMemo(target: { memoId: string } | { newName: string }) {
    const shortfall = pendingShortfall
    setPendingShortfall(null)
    if (!shortfall) return
    const memoId = 'memoId' in target ? target.memoId : await createMemo(target.newName)
    const added = await addDeckShortfall(shortfall, memoId)
    rememberMemo(memoId)
    showToast(added > 0 ? `足りない${added}枚を買い物メモに追加しました` : '足りないカードは、もうそのメモにあります')
  }

  function handleExportClick() {
    if (violations.length > 0) {
      setIsExportConfirmOpen(true)
    } else {
      setIsExportDialogOpen(true)
    }
  }

  async function handleDeckSortOrderChange(order: DeckSortOrder) {
    if (!deck) return
    setDeckSortOrder(order)
    const nextCards =
      order === 'type'
        ? sortDeckCardsByType(deck.cards, cardsById)
        : order === 'levelAsc'
          ? sortDeckCardsByLevel(deck.cards, cardsById)
          : sortDeckCardsByLevelDesc(deck.cards, cardsById)
    await applyDeckChange({ ...deck, cards: nextCards })
  }

  /** ルール違反の「該当カードを光らせる」はデッキ欄側の見た目なので、スマホでは分析タブから自動でデッキタブに切り替える */
  function handleHighlightCards(cardIds: string[]) {
    setHighlightedCardIds(cardIds)
    setMobileTab('deck')
  }

  async function updateEntryPrinting(cardId: string, printingId: string) {
    if (!deck) return
    const nextCards = deck.cards.map((entry) => (entry.cardId === cardId ? { ...entry, printingId } : entry))
    await applyDeckChange({ ...deck, cards: nextCards })
  }

  async function updateChannelPrinting(printingId: string) {
    if (!deck) return
    await applyDeckChange({ ...deck, channelPrintingId: printingId })
  }

  function handleOwnedCountChange(printingId: string, count: number) {
    setOwnedCounts((previous) => {
      const next = previous.filter((row) => row.printingId !== printingId)
      next.push({ printingId, count })
      return next
    })
  }

  async function setCardCount(card: Card, nextCount: number, printingId?: string) {
    if (!deck) return
    if (battleOnly && !playableInBattle(card) && nextCount > (deckCountByCardId.get(card.id) ?? 0)) return
    const clamped = Math.max(0, nextCount)
    const existingIndex = deck.cards.findIndex((entry) => entry.cardId === card.id)
    let nextCards: DeckCardEntry[]
    if (existingIndex >= 0) {
      nextCards =
        clamped === 0
          ? deck.cards.filter((_, index) => index !== existingIndex)
          : deck.cards.map((entry, index) => (index === existingIndex ? { ...entry, count: clamped } : entry))
    } else if (clamped > 0) {
      // 新規追加時は、事前に選んでおいた印刷違い（イラスト違い）があればそれを使う
      nextCards = [...deck.cards, { cardId: card.id, printingId: printingId ?? card.printings[0].printingId, count: clamped }]
    } else {
      nextCards = deck.cards
    }
    await applyDeckChange({ ...deck, cards: nextCards })
  }

  /** お気に入りで絞り込んでいる間は、そのイラストを見せて、そのまま追加する */
  function shownPrinting(card: Card) {
    return filterState.favoriteOnly ? preferredPrinting(card, favoritePrintingIds) : card.printings[0]
  }

  function addOne(card: Card) {
    if (!deck || canAddCard(deck, card, cards)) return
    void setCardCount(card, (deckCountByCardId.get(card.id) ?? 0) + 1, shownPrinting(card).printingId)
  }

  function removeOne(card: Card) {
    void setCardCount(card, (deckCountByCardId.get(card.id) ?? 0) - 1)
  }

  async function handleChannelSelect(channelId: string | null) {
    if (!deck) return
    setIsChannelDialogOpen(false)
    const newChannel = channelId ? cardsById.get(channelId) : null
    await applyDeckChange({ ...deck, channelId, channelPrintingId: newChannel?.printings[0]?.printingId ?? null })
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
    if (!deck) return undefined
    // チャンネルカードは「デッキに入れる枚数」の概念が無く、選んだチャンネルそのものなので、
    // 枚数欄（countControl）は無しで、印刷違い（イラスト）の選択だけ持たせる
    if (card.type === 'channel') {
      return {
        printingId: deck.channelPrintingId ?? card.printings[0].printingId,
        onPrintingChange: (printingId) => void updateChannelPrinting(printingId),
      }
    }
    const currentEntry = deck.cards.find((entry) => entry.cardId === card.id)
    const currentCount = currentEntry?.count ?? 0
    const otherTotal = totalCount - currentCount
    const remainingCapacity = Math.max(0, MAIN_DECK_SIZE - otherTotal)
    const maxCount = isCandidate(channel, card) && (!battleOnly || playableInBattle(card)) ? Math.min(copyLimitFor(card), remainingCapacity) : currentCount
    return {
      countControl: {
        count: currentCount,
        limit: Math.max(maxCount, currentCount),
        onChange: (value, printingId) => void setCardCount(card, value, printingId),
      },
      printingId: currentEntry?.printingId ?? null,
      onPrintingChange: (printingId) => void updateEntryPrinting(card.id, printingId),
    }
  }

  if (!deck) {
    return <ScreenSkeleton />
  }

  const selectedCard = selectedCardId ? (cardsById.get(selectedCardId) ?? null) : null
  const quickAddCard = quickAddCardId ? (cardsById.get(quickAddCardId) ?? null) : null
  const battleIssues = battleOnly ? deckProblems(deck, cards) : []

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex flex-col gap-2 bg-primary px-3 py-2 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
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
            <button type="button" onClick={() => setEditingField('name')} className="truncate text-left text-sm font-bold hover:underline">
              {deck.name}
            </button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="deck-meter" aria-hidden="true">
            <i style={{width: Math.min(100, totalCount * 2) + '%'}} className={totalCount > 50 ? 'bg-warning' : totalCount === 50 ? 'bg-success' : 'rainbow-gradient'} />
          </div>
          <p aria-live="polite" className="font-display text-sm font-bold">
            <span className="deck-number" key={totalCount}>{totalCount}</span>
            <span className="text-xs font-normal text-white/70">/50</span>
          </p>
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

      <div className="border-b border-border px-3 py-2 sm:hidden">
        <Segmented value={mobileTab} options={MOBILE_TAB_OPTIONS} onChange={setMobileTab} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <div
          className={`min-h-0 flex-1 overflow-y-auto border-b border-border p-3 sm:w-3/5 sm:border-b-0 sm:border-r sm:p-2 ${
            mobileTab === 'deck' ? 'flex flex-col' : 'hidden'
          } sm:flex`}
        >
          {displayMode === 'image' && settings.showOwnedCount && (
            <ul aria-label="所持の印の見方" className="mb-1.5 flex shrink-0 flex-wrap justify-end gap-x-3 gap-y-1 text-[11px] text-text-muted sm:mx-auto sm:w-[90%]">
              {(['exact', 'other'] as const).map((mark) => (
                <li key={mark} className="flex items-center gap-1">
                  <OwnedMarkIcon mark={mark} className="w-4" />
                  {OWNED_MARK_LABEL[mark]}
                </li>
              ))}
            </ul>
          )}

          {displayMode === 'image' && (
            <div
              className={`grid grid-cols-5 gap-2 sm:mx-auto sm:w-[90%] sm:gap-1.5 ${orientation === '10x5' ? 'sm:grid-cols-10' : 'sm:grid-cols-5'}`}
            >
              {slots.map((entry, index) => {
                const card = entry ? (cardsById.get(entry.cardId) ?? null) : null
                return (
                  <DeckSlot
                    key={index}
                    ownedMark={marks[index]}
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
        </div>

        <div
          className={`min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 sm:w-2/5 ${
            mobileTab === 'analysis' ? 'flex' : 'hidden'
          } sm:flex`}
        >
          <div>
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <RuleCheckPanel violations={violations} onHighlightCards={handleHighlightCards} />
              <span className={`text-xs font-bold ${isDirty ? 'text-warning' : 'text-text-muted'}`}>
                {isDirty ? '未保存の変更あり' : '保存済み'}
              </span>
            </div>
            <Segmented value={displayMode} options={DISPLAY_MODE_OPTIONS} onChange={setDisplayMode} />
          </div>
          <button
            type="button"
            onClick={() => void handleAddShortfall()}
            className="flex shrink-0 items-center gap-1.5 self-start rounded-full border border-primary px-4 py-2 text-sm font-bold text-primary hover:bg-sky-light"
          >
            <ShoppingCart className="size-4" />
            足りない分を買い物メモに追加
          </button>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={battleOnly} onChange={(event) => setBattleOnly(event.target.checked)} />対戦用の候補だけを表示
          </label>
          {battleOnly && <details className="rounded border border-border p-2 text-sm">
            <summary className="cursor-pointer font-bold">このデッキの対戦チェック</summary>
            {battleIssues.length
              ? <ul className="ml-5 list-disc">{battleIssues.map((problem, index) => <li key={index}>{problem}</li>)}</ul>
              : <p>対戦に使えます。</p>}
          </details>}

          <AnalysisPanel
            cards={deck.cards}
            cardsById={cardsById}
            channel={channel}
            channelPrintingId={deck.channelPrintingId ?? null}
            onViewChannel={() => channel && setQuickAddCardId(channel.id)}
            onChangeChannel={() => setIsChannelDialogOpen(true)}
            sortOrder={deckSortOrder}
            onSortOrderChange={(order) => void handleDeckSortOrderChange(order)}
          />
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-surface">
        {candidateCards.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-3 py-6 text-center text-sm text-text-muted">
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
          <div className="overflow-x-auto">
            <div className="flex gap-2 px-3 py-3">
              {candidateCards.map((card) => {
                const reason = canAddCard(deck, card, cards)
                return (
                  <div key={card.id} className="w-20 shrink-0">
                    <CandidateCard
                      card={card}
                      printingImage={shownPrinting(card).image}
                      deckCount={deckCountByCardId.get(card.id) ?? 0}
                      copyLimit={copyLimitFor(card)}
                      disabled={reason !== null}
                      onClick={() => setQuickAddCardId(card.id)}
                      onAddOne={() => addOne(card)}
                    />
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="border-t border-border p-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="名前・効果・タグで検索"
              className="h-10 min-w-0 flex-1 rounded-md border border-border px-3 text-sm outline-none focus:border-secondary"
            />
            <button
              type="button"
              onClick={() => setIsFilterDialogOpen(true)}
              aria-label={`絞り込み${activeConditionCount > 0 ? `（${activeConditionCount}）` : ''}`}
              className="relative flex h-10 w-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-border text-xs font-bold text-text-main hover:border-secondary sm:w-auto sm:px-3"
            >
              <SlidersHorizontal className="size-4" />
              <span className="hidden sm:inline">
                絞り込み{activeConditionCount > 0 ? `（${activeConditionCount}）` : ''}
              </span>
              {activeConditionCount > 0 && (
                <span className="absolute right-1 top-1 size-1.5 rounded-full bg-secondary sm:hidden" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsSortDialogOpen(true)}
              aria-label="並べ替え"
              className="flex h-10 w-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-border text-xs font-bold text-text-main hover:border-secondary sm:w-auto sm:px-3"
            >
              <ArrowUpDown className="size-4" />
              <span className="hidden sm:inline">並べ替え</span>
            </button>
          </div>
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
          showOwnedStatusFilter={settings.showOwnedStatusFilter}
          value={filterState}
          allCards={cards}
          productNameById={productNameById}
          ownedCountByPrintingId={ownedCountByPrintingId}
          onApply={setFilterState}
          onClose={() => setIsFilterDialogOpen(false)}
        />
      )}

      {quickAddCard && (
        <QuickAddPanel
          initialPrintingId={shownPrinting(quickAddCard).printingId}
          card={quickAddCard}
          deckContext={deckContextFor(quickAddCard)}
          onMoreDetail={() => {
            setSelectedCardId(quickAddCard.id)
            setQuickAddCardId(null)
          }}
          onClose={() => setQuickAddCardId(null)}
        />
      )}

      {selectedCard && (
        <CardDetailDialog
          initialPrintingId={shownPrinting(selectedCard).printingId}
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

      {pendingShortfall && (
        <ShortfallDialog deckName={deck.name} onCancel={() => setPendingShortfall(null)} onPick={(target) => void handlePickMemo(target)} />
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
