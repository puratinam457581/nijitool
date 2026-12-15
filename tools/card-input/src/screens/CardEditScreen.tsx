import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  CLASS_LABEL,
  COLOR_LABEL,
  PRINTING_KIND_LABEL,
  TYPE_LABEL,
  colorCardName,
  colorCardNameKana,
} from '../../../../src/lib/cardLabels.ts'
import {
  addBracketTemplate as addBracketTemplateApi,
  addCardImage,
  addColorCardImage,
  addLiverCandidate as addLiverCandidateApi,
  addTagCandidate,
  fetchTagsForName,
  rawImageUrl,
  removeBracketTemplate as removeBracketTemplateApi,
} from '../api.ts'
import { BracketButtons } from '../components/BracketButtons.tsx'
import { ChipListField } from '../components/ChipListField.tsx'
import { ColorButtons } from '../components/ColorButtons.tsx'
import { LimitedEditor } from '../components/LimitedEditor.tsx'
import { EffectSuggestions } from '../components/EffectSuggestions'
import { effectSource } from '../lib/battleSuggestions'
import { normalizeCard, parseNumberInput } from '../lib/normalizeCard.ts'
import { validateCard } from '../lib/validateCard.ts'
import { BattleEffectEditor } from '../components/BattleEffectEditor.tsx'
import { definitionErrors } from '../../../../src/lib/battle/definition.ts'
import type { Candidates, Card, CardClass, CardType, Color, InputStatus, Printing, PrintingKind } from '../types'

const KEYWORD_CANDIDATES = ['ブロッカー']
const ALL_TYPES: CardType[] = ['liver', 'event', 'stage', 'channel', 'color']
const ALL_CLASSES: CardClass[] = ['sol', 'luna', 'comet', 'stella']
const ALL_PRINTING_KINDS: PrintingKind[] = ['normal', 'parallel', 'special', 'specialSigned']
const ALL_COLORS: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']

function toggleClass(selected: CardClass[], cardClass: CardClass): CardClass[] {
  return selected.includes(cardClass) ? selected.filter((c) => c !== cardClass) : [...selected, cardClass]
}

/** 印刷違いサムネイル横の短い表示。カラーカード（連番管理）は「イラスト${連番}」、それ以外は版の種類 */
function printingKindOrSequenceLabel(printing: Printing): string {
  return printing.sequence !== undefined ? `イラスト${printing.sequence}` : PRINTING_KIND_LABEL[printing.kind ?? 'normal']
}

/** 印刷違いを追加した直後、サーバーの`server/store.ts`が作るのと同じprintingIdをこちらでも組み立てて
 * ローカルのcard.printingsへ反映するためのもの。`PRINTING_KIND_SUFFIX`・`PRINTING_KIND_ORDER`は
 * server/store.tsと同じ規則（変えるときは両方揃えて直すこと） */
const PRINTING_KIND_SUFFIX: Record<PrintingKind, string | null> = {
  normal: null,
  parallel: 'P',
  special: 'S1',
  specialSigned: 'S2',
}
const PRINTING_KIND_ORDER: Record<PrintingKind, number> = {
  normal: 0,
  parallel: 1,
  special: 2,
  specialSigned: 3,
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('画像の読み込みに失敗しました'))
    reader.readAsDataURL(file)
  })
}

export function CardEditScreen({
  code,
  card: initialCard,
  catalog,
  status: initialStatus,
  nextUnenteredCardId,
  candidates,
  onRefreshCandidates,
  onSave,
  onSaveStatusOnly,
  onDelete,
  onBack,
  onNavigate,
}: {
  code: string
  card: Card
  catalog: Card[]
  status: InputStatus | undefined
  nextUnenteredCardId: string | null
  candidates: Candidates
  onRefreshCandidates: () => Promise<void>
  onSave: (card: Card, status: InputStatus) => Promise<void>
  onSaveStatusOnly: (cardId: string, status: InputStatus) => Promise<void>
  onDelete: (cardId: string) => Promise<void>
  onBack: () => void
  onNavigate: (cardId: string) => void
}) {
  const [card, setCard] = useState<Card>(initialCard)
  const confirmedSource = useRef(effectSource(initialCard))
  const needsCheck = effectSource(card) !== confirmedSource.current && !!card.battle && ['ready', 'none'].includes(card.battle.status)
  const [status, setStatus] = useState<InputStatus>(initialStatus ?? { needsReview: false, memo: '' })
  const [editingKind, setEditingKind] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [statusSaved, setStatusSaved] = useState(false)
  /** 画像を差し替えても同じURLになるため、キャッシュを避ける印として印刷違いごとにversionを持つ */
  const [imageVersions, setImageVersions] = useState<Record<string, number>>({})
  const [uploadingPrintingId, setUploadingPrintingId] = useState<string | null>(null)
  const [imageUploadError, setImageUploadError] = useState<string | null>(null)
  const [addPrintingKind, setAddPrintingKind] = useState<PrintingKind>('parallel')
  const [addingPrinting, setAddingPrinting] = useState(false)
  const [addPrintingError, setAddPrintingError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const previousName = useRef(initialCard.name)

  const knownLiverNames = useMemo(() => new Set(candidates.livers.map((l) => l.name)), [candidates])
  const knownTags = useMemo(() => new Set(candidates.tags), [candidates])
  const knownBracketLabels = useMemo(
    () => new Set(candidates.bracketTemplates.filter((t) => t.kind === 'fixed').map((t) => t.label)),
    [candidates],
  )

  const result = useMemo(
    () => validateCard(card, { knownLiverNames, knownTags, knownBracketLabels }),
    [card, knownLiverNames, knownTags, knownBracketLabels],
  )

  /** まだこのカードに無い印刷違いの種類（＝追加できるもの）。例えば通常版しか無ければパラレル等3つ */
  const availablePrintingKinds = useMemo(
    () => ALL_PRINTING_KINDS.filter((k) => !card.printings.some((p) => (p.kind ?? 'normal') === k)),
    [card.printings],
  )

  useEffect(() => {
    if (availablePrintingKinds.length > 0 && !availablePrintingKinds.includes(addPrintingKind)) {
      setAddPrintingKind(availablePrintingKinds[0])
    }
  }, [availablePrintingKinds, addPrintingKind])

  function update(patch: Partial<Card>) {
    setCard((prev) => ({ ...prev, ...patch }))
  }

  function handleNameChange(name: string) {
    const prevName = previousName.current
    setCard((prev) => {
      let relatedLivers = prev.relatedLivers
      if (prev.type === 'liver') {
        if (prevName && relatedLivers.includes(prevName)) {
          relatedLivers = relatedLivers.map((n) => (n === prevName ? name : n))
        } else if (name && !relatedLivers.includes(name)) {
          relatedLivers = [...relatedLivers, name]
        }
      }
      const match = candidates.livers.find((l) => l.name === name)
      const nameKana = match && !prev.nameKana ? match.nameKana : prev.nameKana
      return { ...prev, name, nameKana, relatedLivers }
    })
    previousName.current = name
    if (name.trim()) {
      void applyTagsForName(name)
    }
  }

  async function applyTagsForName(name: string) {
    const tags = await fetchTagsForName(name)
    if (tags && tags.length > 0) {
      setCard((prev) => (prev.name === name && prev.tags.length === 0 ? { ...prev, tags } : prev))
    }
  }

  /**
   * 画像だけを差し替える。カード番号・印刷の種類は今のカードと同じまま送るので、
   * `addCardImage`はこの印刷違いの画像ファイルだけを上書きし、名前・効果テキストなど他の項目は変えない
   */
  async function handleReplaceImage(printing: Card['printings'][number], file: File) {
    setUploadingPrintingId(printing.printingId)
    setImageUploadError(null)
    try {
      const imageBase64 = await readFileAsBase64(file)
      if (card.type === 'color') {
        await addColorCardImage(code, {
          cardId: card.id,
          color: card.colors[0],
          printingId: printing.printingId,
          imageBase64,
        })
      } else {
        await addCardImage(code, {
          cardId: card.id,
          type: card.type,
          classes: card.classes,
          printingKind: printing.kind ?? 'normal',
          imageBase64,
        })
      }
      setImageVersions((prev) => ({ ...prev, [printing.printingId]: (prev[printing.printingId] ?? 0) + 1 }))
    } catch (error) {
      setImageUploadError(error instanceof Error ? error.message : String(error))
    } finally {
      setUploadingPrintingId(null)
    }
  }

  /**
   * イラスト違い（パラレル等）を新しい印刷違いとしてこのカードに追加する。
   * カード番号・種類・クラスは今のカードのものをそのまま送るので、入力し直す必要が無い。
   * `addCardImage`は既にサーバー側のcards.jsonへ追加済みなので、画面側は同じprintingIdを
   * 組み立ててローカルのcard.printingsにも反映する（反映し忘れると、この後の「保存」で
   * 古いprintings配列を書き戻して消してしまうため）
   */
  async function handleAddPrinting(printingKind: PrintingKind, file: File) {
    setAddingPrinting(true)
    setAddPrintingError(null)
    try {
      const imageBase64 = await readFileAsBase64(file)
      await addCardImage(code, {
        cardId: card.id,
        type: card.type,
        classes: card.classes,
        printingKind,
        imageBase64,
      })
      const suffix = PRINTING_KIND_SUFFIX[printingKind]
      const printingId = suffix ? `${card.id}-${suffix}` : card.id
      setCard((prev) => {
        if (prev.printings.some((p) => p.printingId === printingId)) return prev
        const printings = [...prev.printings, { printingId, kind: printingKind, image: printingId }].sort(
          (a, b) => PRINTING_KIND_ORDER[a.kind ?? 'normal'] - PRINTING_KIND_ORDER[b.kind ?? 'normal'],
        )
        return { ...prev, printings }
      })
    } catch (error) {
      setAddPrintingError(error instanceof Error ? error.message : String(error))
    } finally {
      setAddingPrinting(false)
    }
  }

  /**
   * カラーカード専用：イラスト違いを連番で追加する（種類の選択は無し）。
   * `addColorCardImage`が組み立てたprintingIdをそのまま使ってローカルのcard.printingsにも反映する
   */
  async function handleAddColorPrinting(file: File) {
    setAddingPrinting(true)
    setAddPrintingError(null)
    try {
      const imageBase64 = await readFileAsBase64(file)
      const result = await addColorCardImage(code, { cardId: card.id, color: card.colors[0], imageBase64 })
      setCard((prev) => {
        if (prev.printings.some((p) => p.printingId === result.printingId)) return prev
        const sequence = prev.printings.length + 1
        return {
          ...prev,
          printings: [...prev.printings, { printingId: result.printingId, sequence, image: result.printingId }],
        }
      })
    } catch (error) {
      setAddPrintingError(error instanceof Error ? error.message : String(error))
    } finally {
      setAddingPrinting(false)
    }
  }

  async function handleSaveStatusOnly() {
    setStatusSaving(true)
    setStatusSaved(false)
    try {
      await onSaveStatusOnly(card.id, status)
      setStatusSaved(true)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error))
    } finally {
      setStatusSaving(false)
    }
  }

  async function handleSave(advance: boolean) {
    setSaving(true)
    setSaveError(null)
    try {
      const normalized = normalizeCard(card)
      if (needsCheck && normalized.battle) {
        normalized.battle = { ...normalized.battle, status: 'missing', note: '本文・条件変更後の再確認 ' + (normalized.battle.note ?? '') }
      }
      if (normalized.type === 'liver' && normalized.name && !knownLiverNames.has(normalized.name)) {
        await addLiverCandidate(normalized.name, normalized.nameKana)
      }
      await onSave(normalized, status)
      if (advance) {
        if (nextUnenteredCardId) onNavigate(nextUnenteredCardId)
        else onBack()
      } else {
        setCard(normalized)
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    const sure = window.confirm(
      `このカード「${card.name || card.id}」(${card.id})を取り消します。入力した内容と画像は消えます。元には戻せません。よろしいですか？`,
    )
    if (!sure) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await onDelete(card.id)
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : String(error))
      setDeleting(false)
    }
  }

  const canSave = result.errors.length === 0 && (!card.battle || !definitionErrors(card.battle).length) && !saving

  return (
    <div className="mx-auto max-w-6xl p-4 pb-24">
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={onBack} className="text-sm text-indigo-600">
          ← 一覧に戻る
        </button>
        <div className="font-mono text-sm text-gray-500">
          {card.id}（{code}）
        </div>
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={deleting}
          className="text-xs text-red-600 underline disabled:opacity-40"
        >
          {deleting ? '取り消し中…' : 'このカードを取り消す（間違えて登録した場合）'}
        </button>
      </div>
      {deleteError && <div className="mb-4 text-sm text-red-600">取り消しに失敗しました: {deleteError}</div>}

      <div className="flex items-start gap-6">
        <div className="sticky top-4 flex w-80 shrink-0 flex-col gap-3">
          {imageUploadError && <div className="rounded bg-red-50 p-2 text-xs text-red-700">{imageUploadError}</div>}
          {card.printings.map((printing) => {
            const version = imageVersions[printing.printingId]
            const imageUrl = version
              ? `${rawImageUrl(code, printing.printingId)}?v=${version}`
              : rawImageUrl(code, printing.printingId)
            const uploading = uploadingPrintingId === printing.printingId
            return (
              <div key={printing.printingId} className="text-center">
                <img src={imageUrl} alt={printing.printingId} className="w-full rounded border border-gray-200" />
                <div className="mt-1 text-xs text-gray-500">{printingKindOrSequenceLabel(printing)}</div>
                <div className="font-mono text-[10px] text-gray-400">{printing.printingId}</div>
                <label className="mt-1 inline-block cursor-pointer text-xs text-indigo-600 underline">
                  {uploading ? '差し替え中…' : '画像を差し替え'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void handleReplaceImage(printing, file)
                    }}
                  />
                </label>
              </div>
            )
          })}

          <div className="rounded border border-dashed border-gray-300 p-2 text-center">
            {card.type === 'color' ? (
              <label className="block cursor-pointer text-xs text-indigo-600 underline">
                {addingPrinting ? '追加中…' : '＋ イラスト違いを登録（画像を選ぶ）'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={addingPrinting}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void handleAddColorPrinting(file)
                  }}
                />
              </label>
            ) : availablePrintingKinds.length === 0 ? (
              <p className="text-xs text-gray-400">追加できる印刷違いの種類はもうありません</p>
            ) : (
              <>
                <select
                  value={addPrintingKind}
                  onChange={(e) => setAddPrintingKind(e.target.value as PrintingKind)}
                  disabled={addingPrinting}
                  className="mb-1 w-full rounded border border-gray-300 px-1 py-0.5 text-xs"
                >
                  {availablePrintingKinds.map((k) => (
                    <option key={k} value={k}>
                      {PRINTING_KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
                <label className="block cursor-pointer text-xs text-indigo-600 underline">
                  {addingPrinting ? '追加中…' : '＋ イラスト違いを登録（画像を選ぶ）'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={addingPrinting}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void handleAddPrinting(addPrintingKind, file)
                    }}
                  />
                </label>
              </>
            )}
            {addPrintingError && <p className="mt-1 text-xs text-red-600">{addPrintingError}</p>}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded bg-gray-50 p-3 text-sm">
            <span>
              種類: <strong>{TYPE_LABEL[card.type]}</strong>
            </span>
            {card.type === 'color' ? (
              <span>
                色: <strong>{COLOR_LABEL[card.colors[0]]}</strong>
              </span>
            ) : (
              <span>
                クラス: <strong>{card.classes.map((c) => CLASS_LABEL[c]).join('＋') || 'なし'}</strong>
              </span>
            )}
            <span>商品: {card.products.join(', ')}</span>
            <button type="button" onClick={() => setEditingKind((v) => !v)} className="ml-auto text-xs text-indigo-600 underline">
              {editingKind ? '閉じる' : '変更'}
            </button>
          </div>

          {editingKind && (
            <div className="mb-4 flex flex-wrap items-start gap-4 rounded border border-gray-200 p-3 text-sm">
              <label className="flex items-center gap-2">
                種類
                <select
                  value={card.type}
                  onChange={(e) => update({ type: e.target.value as CardType })}
                  className="rounded border border-gray-300 px-2 py-1"
                >
                  {ALL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              {card.type === 'color' ? (
                <label className="flex items-center gap-2">
                  色
                  <select
                    value={card.colors[0] ?? 'R'}
                    onChange={(e) => {
                      const color = e.target.value as Color
                      update({ colors: [color], name: colorCardName(color), nameKana: colorCardNameKana(color) })
                    }}
                    className="rounded border border-gray-300 px-2 py-1"
                  >
                    {ALL_COLORS.map((c) => (
                      <option key={c} value={c}>
                        {COLOR_LABEL[c]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="flex items-center gap-2">
                  クラス
                  <div className="flex flex-wrap gap-3">
                    {ALL_CLASSES.map((c) => (
                      <label key={c} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={card.classes.includes(c)}
                          onChange={() => update({ classes: toggleClass(card.classes, c) })}
                        />
                        {CLASS_LABEL[c]}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-4">
        <Field label="名前">
          <input
            list={card.type === 'liver' ? 'liver-name-candidates' : undefined}
            value={card.name}
            onChange={(e) => handleNameChange(e.target.value)}
            readOnly={card.type === 'color'}
            className="w-full rounded border border-gray-300 px-2 py-1"
          />
          {card.type === 'color' && (
            <p className="mt-1 text-xs text-gray-400">カラーカードは色から自動で決まります（「変更」から色を選び直せます）</p>
          )}
          {card.type === 'liver' && (
            <datalist id="liver-name-candidates">
              {candidates.livers.map((l) => (
                <option key={l.name} value={l.name} />
              ))}
            </datalist>
          )}
        </Field>

        <Field label="読み仮名">
          <input
            value={card.nameKana}
            onChange={(e) => update({ nameKana: e.target.value })}
            readOnly={card.type === 'color'}
            className="w-full rounded border border-gray-300 px-2 py-1"
          />
        </Field>

        {card.type !== 'channel' && card.type !== 'color' && (
          <Field label="Lv（0〜7）">
            <input
              value={card.level ?? ''}
              onChange={(e) => update({ level: parseNumberInput(e.target.value) })}
              className="w-24 rounded border border-gray-300 px-2 py-1"
            />
          </Field>
        )}

        {card.type === 'liver' && (
          <>
            <Field label="パワー">
              <input
                value={card.power ?? ''}
                onChange={(e) => update({ power: parseNumberInput(e.target.value) })}
                className="w-32 rounded border border-gray-300 px-2 py-1"
              />
            </Field>
            <Field label="色">
              <ColorButtons value={card.colors} onChange={(colors) => update({ colors })} />
            </Field>
          </>
        )}

        {card.type === 'channel' && (
          <Field label="トリガー色">
            <ColorButtons value={card.triggerColors} onChange={(triggerColors) => update({ triggerColors })} />
          </Field>
        )}

        {card.type !== 'color' && (
          <>
        <Field label="タグ">
          <ChipListField
            listId="tag-candidates"
            value={card.tags}
            onChange={(tags) => update({ tags })}
            candidates={candidates.tags}
            onAddCandidate={(tag) => void addTag(tag)}
          />
        </Field>

        <Field label="限定">
          <LimitedEditor
            value={card.limited}
            onChange={(limited) => update({ limited })}
            liverCandidates={candidates.livers}
            tagCandidates={candidates.tags}
          />
        </Field>

        <Field label="IRIS ONE">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={card.irisOne} onChange={(e) => update({ irisOne: e.target.checked })} />
            IRIS ONE 対象
          </label>
        </Field>

        <Field label="キーワード能力">
          <ChipListField
            listId="keyword-candidates"
            value={card.keywords}
            onChange={(keywords) => update({ keywords })}
            candidates={KEYWORD_CANDIDATES}
          />
        </Field>

        <Field label="効果テキスト">
          <textarea
            ref={textareaRef}
            value={card.text}
            onChange={(e) => update({ text: e.target.value })}
            rows={4}
            className="w-full rounded border border-gray-300 px-2 py-1 font-mono text-sm"
          />
          <BracketButtons
            templates={candidates.bracketTemplates}
            textareaRef={textareaRef}
            text={card.text}
            onChange={(text) => update({ text })}
            onAddTemplate={(label, kind) => void addBracketTemplate(label, kind)}
            onRemoveTemplate={(label) => void removeBracketTemplate(label)}
          />
        </Field>

        {needsCheck && <p role="status">本文または条件が変わりました。効果を再確認するまで未実装として保存します。</p>}
        <EffectSuggestions card={card} catalog={catalog} onChange={battle => update({ battle })} />
        <BattleEffectEditor card={needsCheck && card.battle ? { ...card, battle: { ...card.battle, status: 'missing' } } : card} onChange={battle => {
          confirmedSource.current = effectSource(card)
          update({ battle })
        }} />

        <Field label="関わるライバー">
          {card.type === 'channel' && (
            <p className="mb-2 text-xs text-indigo-700">チャンネルは必須：このチャンネルのライバー名を入れてください</p>
          )}
          {card.type === 'event' || card.type === 'stage' ? (
            <p className="mb-2 text-xs text-gray-500">任意：絵に描かれたライバーがいれば入れてください</p>
          ) : null}
          <ChipListField
            listId="related-liver-candidates"
            value={card.relatedLivers}
            onChange={(relatedLivers) => update({ relatedLivers })}
            candidates={candidates.livers.map((l) => l.name)}
            unknownValues={new Set(card.relatedLivers.filter((n) => !knownLiverNames.has(n)))}
            readOnly={card.type === 'liver'}
          />
        </Field>
          </>
        )}

        <Field label="印刷違い・レアリティ">
          <div className="space-y-2">
            {card.printings.map((printing, index) => (
              <div key={printing.printingId} className="flex items-center gap-3 text-sm">
                <a
                  href={rawImageUrl(code, printing.printingId)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-48 font-mono text-xs text-indigo-600 underline"
                >
                  {printing.printingId}
                </a>
                <span className="w-32 text-xs text-gray-500">{PRINTING_KIND_LABEL[printing.kind ?? 'normal']}</span>
                <input
                  value={printing.rarity ?? ''}
                  onChange={(e) => {
                    const printings = [...card.printings]
                    printings[index] = { ...printing, rarity: e.target.value }
                    update({ printings })
                  }}
                  placeholder="例: SR"
                  className="w-24 rounded border border-gray-300 px-2 py-1"
                />
              </div>
            ))}
          </div>
        </Field>

        <Field label="再録元（任意）">
          <input
            value={card.reprintOf ?? ''}
            onChange={(e) => update({ reprintOf: e.target.value || undefined })}
            placeholder="例: NJ-BP01-010"
            className="w-48 rounded border border-gray-300 px-2 py-1"
          />
        </Field>

        <Field label="要確認">
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={status.needsReview}
              onChange={(e) => setStatus((prev) => ({ ...prev, needsReview: e.target.checked }))}
            />
            要確認の印を付ける
          </label>
          <textarea
            value={status.memo}
            onChange={(e) => setStatus((prev) => ({ ...prev, memo: e.target.value }))}
            placeholder="メモ（任意）"
            rows={2}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
          />
          <button
            type="button"
            onClick={() => void handleSaveStatusOnly()}
            disabled={statusSaving}
            className="mt-2 rounded border border-gray-300 px-3 py-1 text-xs disabled:opacity-40"
          >
            この印・メモだけ保存
          </button>
          {statusSaved && <span className="ml-2 text-xs text-green-700">保存しました</span>}
        </Field>
          </div>
        </div>
      </div>

      {(result.errors.length > 0 || result.warnings.length > 0) && (
        <div className="mt-4 space-y-2">
          {result.errors.length > 0 && (
            <div className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700">
              {result.errors.map((e, i) => (
                <div key={i}>・{e.message}</div>
              ))}
            </div>
          )}
          {result.warnings.length > 0 && (
            <div className="rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-800">
              {result.warnings.map((w, i) => (
                <div key={i}>・{w.message}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {saveError && <div className="mt-2 text-sm text-red-600">保存に失敗しました: {saveError}</div>}

      <div className="fixed bottom-0 left-0 right-0 flex justify-center gap-3 border-t border-gray-200 bg-white p-3">
        <button type="button" onClick={() => void handleSave(false)} disabled={!canSave} className="rounded border border-gray-300 px-4 py-2 text-sm disabled:opacity-40">
          保存
        </button>
        <button
          type="button"
          onClick={() => void handleSave(true)}
          disabled={!canSave}
          className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          保存して次の未入力へ
        </button>
      </div>
    </div>
  )

  async function addTag(tag: string) {
    await addTagCandidate(tag)
    await onRefreshCandidates()
  }

  async function addBracketTemplate(label: string, kind: 'fixed' | 'trigger') {
    await addBracketTemplateApi(label, kind)
    await onRefreshCandidates()
  }

  async function removeBracketTemplate(label: string) {
    await removeBracketTemplateApi(label)
    await onRefreshCandidates()
  }

  async function addLiverCandidate(name: string, nameKana: string) {
    await addLiverCandidateApi({ name, nameKana })
    await onRefreshCandidates()
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-bold text-gray-500">{label}</div>
      {children}
    </div>
  )
}
