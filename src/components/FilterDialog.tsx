// CONTENTS.md 5-04 ダイアログ：絞り込み
import { useMemo, useState } from 'react'
import { CLASS_LABEL, TYPE_LABEL } from '../lib/cardLabels'
import { DEFAULT_FILTER_STATE, filterCards, type FilterState, type OwnedStatus, type TriState } from '../lib/filter'
import type { ProductMetaRow } from '../lib/db'
import { useSettings } from '../lib/settingsContext'
import type { Card, CardClass, CardType, Color } from '../types/card'
import { ColorDots } from './ColorDots'
import { Dialog } from './Dialog'
import { OptionButton } from './OptionButton'
import { Segmented } from './Segmented'

const TYPES: CardType[] = ['liver', 'event', 'stage', 'channel']
const CLASSES: CardClass[] = ['sol', 'luna', 'comet', 'stella']
const COLORS: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']

interface FilterDialogProps {
  value: FilterState
  allCards: Card[]
  productNameById: Map<string, ProductMetaRow>
  ownedCountByPrintingId: Map<string, number>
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
  onApply,
  onClose,
}: FilterDialogProps) {
  const { settings } = useSettings()
  const [draft, setDraft] = useState<FilterState>(value)

  const allTags = useMemo(() => Array.from(new Set(allCards.flatMap((card) => card.tags))).sort(), [allCards])
  const allKeywords = useMemo(() => Array.from(new Set(allCards.flatMap((card) => card.keywords))).sort(), [allCards])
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
  const allProducts = useMemo(
    () => Array.from(new Set(allCards.flatMap((card) => card.products))),
    [allCards],
  )

  const previewCount = useMemo(
    () => filterCards(allCards, draft, ownedCountByPrintingId).length,
    [allCards, draft, ownedCountByPrintingId],
  )

  return (
    <Dialog ariaLabel="絞り込み" onClose={onClose} maxWidthPx={640}>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-main">絞り込み</h2>
          <button
            type="button"
            onClick={() => setDraft(DEFAULT_FILTER_STATE)}
            className="text-sm font-bold text-secondary hover:underline"
          >
            すべて解除
          </button>
        </div>

        <Section title="種類">
          <OptionGrid>
            {TYPES.map((type) => (
              <OptionButton
                key={type}
                label={TYPE_LABEL[type]}
                selected={draft.types.includes(type)}
                onClick={() => setDraft((prev) => ({ ...prev, types: toggleItem(prev.types, type) }))}
              />
            ))}
          </OptionGrid>
        </Section>

        <Section title="クラス">
          <OptionGrid>
            {CLASSES.map((cardClass) => (
              <OptionButton
                key={cardClass}
                label={CLASS_LABEL[cardClass]}
                selected={draft.classes.includes(cardClass)}
                onClick={() => setDraft((prev) => ({ ...prev, classes: toggleItem(prev.classes, cardClass) }))}
              />
            ))}
          </OptionGrid>
        </Section>

        <Section title="色">
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, colors: toggleItem(prev.colors, color) }))}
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
              onChange={(colorMode) => setDraft((prev) => ({ ...prev, colorMode }))}
            />
          </div>
        </Section>

        <Section title="トリガー色">
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, triggerColors: toggleItem(prev.triggerColors, color) }))}
                className={`rounded-full border-2 p-1 ${
                  draft.triggerColors.includes(color) ? 'border-primary' : 'border-transparent'
                }`}
              >
                <ColorDots colors={[color]} size="lg" />
              </button>
            ))}
          </div>
        </Section>

        <Section title="Lv">
          <RangeInputs
            min={draft.levelMin}
            max={draft.levelMax}
            onChange={(levelMin, levelMax) => setDraft((prev) => ({ ...prev, levelMin, levelMax }))}
          />
        </Section>

        <Section title="パワー">
          <RangeInputs
            min={draft.powerMin}
            max={draft.powerMax}
            onChange={(powerMin, powerMax) => setDraft((prev) => ({ ...prev, powerMin, powerMax }))}
          />
        </Section>

        {allTags.length > 0 && (
          <Section title="#タグ">
            <OptionGrid>
              {allTags.map((tag) => (
                <OptionButton
                  key={tag}
                  label={`#${tag}`}
                  selected={draft.tags.includes(tag)}
                  onClick={() => setDraft((prev) => ({ ...prev, tags: toggleItem(prev.tags, tag) }))}
                />
              ))}
            </OptionGrid>
          </Section>
        )}

        <Section title="レアリティ">
          <OptionGrid>
            {allRarities.map((rarity) => (
              <OptionButton
                key={rarity}
                label={rarity}
                selected={draft.rarities.includes(rarity)}
                onClick={() => setDraft((prev) => ({ ...prev, rarities: toggleItem(prev.rarities, rarity) }))}
              />
            ))}
          </OptionGrid>
        </Section>

        <Section title="収録商品">
          <OptionGrid>
            {allProducts.map((productId) => (
              <OptionButton
                key={productId}
                label={productNameById.get(productId)?.name ?? productId}
                selected={draft.products.includes(productId)}
                onClick={() => setDraft((prev) => ({ ...prev, products: toggleItem(prev.products, productId) }))}
              />
            ))}
          </OptionGrid>
        </Section>

        <Section title="限定">
          <TriStateSegmented
            value={draft.limited}
            onChange={(limited) => setDraft((prev) => ({ ...prev, limited }))}
          />
        </Section>

        <Section title="IRIS ONE">
          <TriStateSegmented
            value={draft.irisOne}
            onChange={(irisOne) => setDraft((prev) => ({ ...prev, irisOne }))}
          />
        </Section>

        {allKeywords.length > 0 && (
          <Section title="キーワード能力">
            <OptionGrid>
              {allKeywords.map((keyword) => (
                <OptionButton
                  key={keyword}
                  label={keyword}
                  selected={draft.keywords.includes(keyword)}
                  onClick={() => setDraft((prev) => ({ ...prev, keywords: toggleItem(prev.keywords, keyword) }))}
                />
              ))}
            </OptionGrid>
          </Section>
        )}

        {settings.showOwnedStatusFilter && (
          <Section title="所持状況">
            <Segmented<OwnedStatus>
              value={draft.ownedStatus}
              options={[
                { value: 'any', label: '指定なし' },
                { value: 'owned', label: '持っている' },
                { value: 'notOwned', label: '持っていない' },
                { value: 'lessThanFour', label: '4枚未満' },
              ]}
              onChange={(ownedStatus) => setDraft((prev) => ({ ...prev, ownedStatus }))}
            />
          </Section>
        )}

        <button
          type="button"
          onClick={() => onApply(draft)}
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

function RangeInputs({
  min,
  max,
  onChange,
}: {
  min: number | null
  max: number | null
  onChange: (min: number | null, max: number | null) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        value={min ?? ''}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value), max)}
        placeholder="最小"
        className="h-10 w-24 rounded-md border border-border px-2 text-sm outline-none focus:border-secondary"
      />
      <span className="text-text-muted">〜</span>
      <input
        type="number"
        value={max ?? ''}
        onChange={(event) => onChange(min, event.target.value === '' ? null : Number(event.target.value))}
        placeholder="最大"
        className="h-10 w-24 rounded-md border border-border px-2 text-sm outline-none focus:border-secondary"
      />
    </div>
  )
}
