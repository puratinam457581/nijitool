// CONTENTS.md 5-04 ダイアログ：絞り込み。
// 項目を選ぶと（下までスクロールしてボタンを押さなくても）その場ですぐ一覧に反映される（2026-12-07）
import { useMemo, useState } from 'react'
import { CLASS_LABEL, TYPE_LABEL, classIconUrl } from '../lib/cardLabels'
import {
  DEFAULT_FILTER_STATE,
  filterCards,
  keywordOptions,
  productOptions,
  tagOptions,
  type FilterState,
  type OwnedStatus,
  type TriState,
} from '../lib/filter'
import type { ProductMetaRow } from '../lib/db'
import { useFavoritePrintingIds } from '../lib/favorites'
import type { Card, CardClass, CardType, Color } from '../types/card'
import { ColorDots } from './ColorDots'
import { Dialog } from './Dialog'
import { DualRangeSlider } from './DualRangeSlider'
import { MultiSelectPicker } from './MultiSelectPicker'
import { OptionButton } from './OptionButton'
import { Segmented } from './Segmented'

const TYPES: CardType[] = ['liver', 'event', 'stage', 'channel']
const CLASSES: CardClass[] = ['sol', 'luna', 'comet', 'stella']
const COLORS: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']

interface FilterDialogProps {
  value: FilterState
  allCards: Card[]
  productNameById: ReadonlyMap<string, Pick<ProductMetaRow, 'name' | 'releaseDate'>>
  ownedCountByPrintingId: Map<string, number>
  showOwnedStatusFilter: boolean
  includeColorCards?: boolean
  showClassIcons?: boolean
  cardsForCount?: Card[]
  onApply: (filter: FilterState) => void
  onClose: () => void
}

function toggleItem<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item]
}

export function FilterDialog({
  value,
  allCards,
  productNameById,
  ownedCountByPrintingId,
  showOwnedStatusFilter,
  includeColorCards = false,
  showClassIcons = true,
  cardsForCount = allCards,
  onApply,
  onClose,
}: FilterDialogProps) {
  const [draft, setDraft] = useState<FilterState>(value)
  const favoritePrintingIds = useFavoritePrintingIds()

  /** 項目を選んだその場で一覧に反映する（下までスクロールしてボタンを押す必要が無いように。2026-12-07） */
  function update(updater: (prev: FilterState) => FilterState) {
    const next = updater(draft)
    setDraft(next)
    onApply(next)
  }

  const tagItems = useMemo(() => tagOptions(allCards), [allCards])
  const keywordItems = useMemo(() => keywordOptions(allCards), [allCards])
  const productItems = useMemo(() => productOptions(allCards, productNameById), [allCards, productNameById])
  const allRarities = useMemo(
    () =>
      Array.from(
        new Set(
          allCards
            .flatMap((card) => card.printings.map((printing) => printing.rarity))
            .filter((rarity): rarity is string => rarity !== undefined),
        ),
      ).sort(),
    [allCards],
  )

  const previewCount = useMemo(
    () => filterCards(cardsForCount, draft, ownedCountByPrintingId, favoritePrintingIds).length,
    [cardsForCount, draft, ownedCountByPrintingId, favoritePrintingIds],
  )

  return (
    <Dialog ariaLabel="絞り込み" onClose={onClose} maxWidthPx={640}>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-main">絞り込み</h2>
          <button
            type="button"
            onClick={() => update(() => DEFAULT_FILTER_STATE)}
            className="text-sm font-bold text-secondary hover:underline"
          >
            すべて解除
          </button>
        </div>

        <Section title="お気に入り">
          <Segmented
            value={draft.favoriteOnly ? 'favorite' : 'any'}
            options={[
              { value: 'any', label: '指定なし' },
              { value: 'favorite', label: 'お気に入りのみ' },
            ]}
            onChange={(value) => update((prev) => ({ ...prev, favoriteOnly: value === 'favorite' }))}
          />
        </Section>

        <Section title="種類">
          <OptionGrid>
            {(includeColorCards ? [...TYPES, 'color' as const] : TYPES).map((type) => (
              <OptionButton
                key={type}
                label={TYPE_LABEL[type]}
                selected={draft.types.includes(type)}
                onClick={() => update((prev) => ({ ...prev, types: toggleItem(prev.types, type) }))}
              />
            ))}
          </OptionGrid>
        </Section>

        <Section title="クラス">
          <div className="flex flex-wrap gap-2">
            {CLASSES.map((cardClass) => (
              <ClassOptionButton
                key={cardClass}
                cardClass={cardClass}
                showIcon={showClassIcons}
                selected={draft.classes.includes(cardClass)}
                onClick={() => update((prev) => ({ ...prev, classes: toggleItem(prev.classes, cardClass) }))}
              />
            ))}
          </div>
        </Section>

        <Section title="色">
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => update((prev) => ({ ...prev, colors: toggleItem(prev.colors, color) }))}
                className={`rounded-full border-2 p-1 ${
                  draft.colors.includes(color) ? 'border-primary' : 'border-transparent'
                }`}
              >
                <ColorDots colors={[color]} size="lg" />
              </button>
            ))}
            <Segmented
              value={draft.colorMode}
              options={[
                { value: 'any', label: 'いずれかを含む' },
                { value: 'all', label: 'すべて含む' },
              ]}
              onChange={(colorMode) => update((prev) => ({ ...prev, colorMode }))}
            />
          </div>
        </Section>

        <Section title="Lv">
          <DualRangeSlider
            min={0}
            max={allCards.reduce((max, card) => Math.max(max, card.level ?? 0), 10)}
            step={1}
            valueMin={draft.levelMin}
            valueMax={draft.levelMax}
            onChange={(levelMin, levelMax) => update((prev) => ({ ...prev, levelMin, levelMax }))}
          />
        </Section>

        <Section title="パワー">
          <DualRangeSlider
            min={0}
            max={20000}
            step={1000}
            valueMin={draft.powerMin}
            valueMax={draft.powerMax}
            onChange={(powerMin, powerMax) => update((prev) => ({ ...prev, powerMin, powerMax }))}
            formatValue={(value) => value.toLocaleString('ja-JP')}
          />
        </Section>

        {tagItems.length > 0 && (
          <Section title="#タグ">
            <MultiSelectPicker
              title="タグを選択"
              searchPlaceholder="タグで検索…"
              options={tagItems}
              selected={draft.tags}
              onChange={(tags) => update((prev) => ({ ...prev, tags }))}
            />
          </Section>
        )}

        <Section title="レアリティ">
          <OptionGrid>
            {allRarities.map((rarity) => (
              <OptionButton
                key={rarity}
                label={rarity}
                selected={draft.rarities.includes(rarity)}
                onClick={() => update((prev) => ({ ...prev, rarities: toggleItem(prev.rarities, rarity) }))}
              />
            ))}
          </OptionGrid>
        </Section>

        <Section title="収録商品">
          <MultiSelectPicker
            title="収録商品を選択"
            searchPlaceholder="商品名で検索…"
            options={productItems}
            selected={draft.products}
            onChange={(products) => update((prev) => ({ ...prev, products }))}
          />
        </Section>

        <Section title="限定">
          <TriStateSegmented value={draft.limited} onChange={(limited) => update((prev) => ({ ...prev, limited }))} />
        </Section>

        <Section title="IRIS ONE">
          <TriStateSegmented value={draft.irisOne} onChange={(irisOne) => update((prev) => ({ ...prev, irisOne }))} />
        </Section>

        {keywordItems.length > 0 && (
          <Section title="キーワード能力">
            <MultiSelectPicker
              title="キーワード能力を選択"
              searchPlaceholder="キーワード能力で検索…"
              options={keywordItems}
              selected={draft.keywords}
              onChange={(keywords) => update((prev) => ({ ...prev, keywords }))}
            />
          </Section>
        )}

        {showOwnedStatusFilter && (
          <Section title="所持状況">
            <Segmented<OwnedStatus>
              value={draft.ownedStatus}
              options={[
                { value: 'any', label: '指定なし' },
                { value: 'owned', label: '持っている' },
                { value: 'notOwned', label: '持っていない' },
                { value: 'lessThanFour', label: '4枚未満' },
              ]}
              onChange={(ownedStatus) => update((prev) => ({ ...prev, ownedStatus }))}
            />
          </Section>
        )}

        <button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-full bg-primary font-bold text-white transition hover:-translate-y-px hover:brightness-110"
        >
          {previewCount}件を表示
        </button>
      </div>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold text-text-muted">{title}</h3>
      {children}
    </section>
  )
}

function OptionGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>
}

/** クラスの選択肢。公式のデッキメーカーの絞り込み表示を参考に、アイコン＋カタカナ名を縦に並べる（漢字表記は無し） */
function ClassOptionButton({
  cardClass,
  showIcon,
  selected,
  onClick,
}: {
  cardClass: CardClass
  showIcon: boolean
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex w-20 flex-col items-center justify-center gap-1 rounded-md border transition-colors ${showIcon ? 'h-20' : 'h-11'} ${
        selected ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-text-main'
      }`}
    >
      {showIcon && <img src={classIconUrl(cardClass)} alt="" aria-hidden="true" className="h-8 w-8" />}
      <span className="text-xs font-bold">{CLASS_LABEL[cardClass]}</span>
    </button>
  )
}

function TriStateSegmented({ value, onChange }: { value: TriState; onChange: (value: TriState) => void }) {
  return (
    <Segmented<TriState>
      value={value}
      options={[
        { value: 'any', label: '指定なし' },
        { value: 'yes', label: 'あり' },
        { value: 'no', label: 'なし' },
      ]}
      onChange={onChange}
    />
  )
}
