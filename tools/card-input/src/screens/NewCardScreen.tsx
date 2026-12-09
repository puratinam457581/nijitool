import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { CLASS_LABEL, COLOR_LABEL, PRINTING_KIND_LABEL, TYPE_LABEL } from '../../../../src/lib/cardLabels.ts'
import { addCardImage, addColorCardImage } from '../api.ts'
import type { CardClass, CardType, Color, PrintingKind } from '../types'

const ALL_TYPES: CardType[] = ['liver', 'event', 'stage', 'channel', 'color']
const ALL_CLASSES: CardClass[] = ['sol', 'luna', 'comet', 'stella']
const ALL_PRINTING_KINDS: PrintingKind[] = ['normal', 'parallel', 'special', 'specialSigned']
const ALL_COLORS: Color[] = ['R', 'O', 'Y', 'G', 'B', 'I', 'V']
const NEW_CODE_OPTION = '__new__'

function toggleClass(selected: CardClass[], cardClass: CardClass): CardClass[] {
  return selected.includes(cardClass) ? selected.filter((c) => c !== cardClass) : [...selected, cardClass]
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

export function NewCardScreen({
  productCodes,
  onBack,
  onCreated,
}: {
  productCodes: string[]
  onBack: () => void
  onCreated: (code: string, cardId: string) => void
}) {
  const [code, setCode] = useState('')
  const [isNewCode, setIsNewCode] = useState(productCodes.length === 0)
  const [cardId, setCardId] = useState('')
  const [type, setType] = useState<CardType>('liver')
  const [cardClasses, setCardClasses] = useState<CardClass[]>(['sol'])
  const [color, setColor] = useState<Color>('R')
  const [printingKind, setPrintingKind] = useState<PrintingKind>('normal')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const normalizedCode = code.trim()
  const normalizedCardId = cardId.trim()
  const cardIdError =
    normalizedCardId && !/^NJ-[A-Za-z0-9]+-\d{3}$/.test(normalizedCardId)
      ? '形式が正しくありません（例: NJ-BP01-045）'
      : normalizedCardId && normalizedCode && !normalizedCardId.includes(normalizedCode)
        ? '商品コードとカード番号が食い違っています'
        : null

  const canSubmit =
    !!normalizedCode &&
    !!normalizedCardId &&
    !cardIdError &&
    !!file &&
    !submitting &&
    (type === 'color' || cardClasses.length > 0)

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0] ?? null
    setFile(next)
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return next ? URL.createObjectURL(next) : null
    })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!file || !canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      const imageBase64 = await readFileAsBase64(file)
      if (type === 'color') {
        const result = await addColorCardImage(normalizedCode, {
          cardId: normalizedCardId,
          color,
          imageBase64,
        })
        onCreated(normalizedCode, result.cardId)
      } else {
        const result = await addCardImage(normalizedCode, {
          cardId: normalizedCardId,
          type,
          classes: cardClasses,
          printingKind,
          imageBase64,
        })
        onCreated(normalizedCode, result.cardId)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl p-4 pb-24">
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={onBack} className="text-sm text-indigo-600">
          ← 一覧に戻る
        </button>
        <h1 className="text-sm font-bold text-gray-500">新規カード追加</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="商品コード">
          {isNewCode ? (
            <>
              <div className="flex items-center gap-2">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="例: BP02"
                  className="w-48 rounded border border-gray-300 px-2 py-1"
                  autoFocus
                />
                {productCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewCode(false)
                      setCode('')
                    }}
                    className="text-xs text-indigo-600"
                  >
                    一覧から選ぶ
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-400">まだ無いコードなので、新しい商品として作られます</p>
            </>
          ) : (
            <select
              value={code}
              onChange={(e) => {
                if (e.target.value === NEW_CODE_OPTION) {
                  setIsNewCode(true)
                  setCode('')
                } else {
                  setCode(e.target.value)
                }
              }}
              className="w-48 rounded border border-gray-300 px-2 py-1"
            >
              <option value="" disabled>
                選択してください
              </option>
              {productCodes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value={NEW_CODE_OPTION}>＋ 新しい商品コードを入力…</option>
            </select>
          )}
        </Field>

        <Field label="カード番号">
          <input
            value={cardId}
            onChange={(e) => setCardId(e.target.value)}
            placeholder="例: NJ-BP01-045"
            className="w-56 rounded border border-gray-300 px-2 py-1 font-mono"
          />
          {cardIdError && <p className="mt-1 text-xs text-red-600">{cardIdError}</p>}
        </Field>

        <Field label="種類">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CardType)}
            className="rounded border border-gray-300 px-2 py-1"
          >
            {ALL_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>

        {type === 'color' ? (
          <Field label="色">
            <select
              value={color}
              onChange={(e) => setColor(e.target.value as Color)}
              className="rounded border border-gray-300 px-2 py-1"
            >
              {ALL_COLORS.map((c) => (
                <option key={c} value={c}>
                  {COLOR_LABEL[c]}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-400">
              カラーカードは名前・クラス等を持たず、色だけで区別します。名前は色から自動で入ります
            </p>
          </Field>
        ) : (
          <Field label="クラス">
            <div className="flex flex-wrap gap-3">
              {ALL_CLASSES.map((c) => (
                <label key={c} className="flex items-center gap-1 text-sm">
                  <input
                    type="checkbox"
                    checked={cardClasses.includes(c)}
                    onChange={() => setCardClasses((prev) => toggleClass(prev, c))}
                  />
                  {CLASS_LABEL[c]}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-gray-400">
              2つ以上選べます（例: チャンネルカードがルナ＋コメットの両方を持つ場合）
            </p>
          </Field>
        )}

        {type !== 'color' && (
          <Field label="印刷違いの種類">
            <select
              value={printingKind}
              onChange={(e) => setPrintingKind(e.target.value as PrintingKind)}
              className="rounded border border-gray-300 px-2 py-1"
            >
              {ALL_PRINTING_KINDS.map((k) => (
                <option key={k} value={k}>
                  {PRINTING_KIND_LABEL[k]}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-400">
              既にあるカードにパラレル等を追加するときは、ここではなくそのカードの編集画面にある「＋
              イラスト違いを登録」を使ってください
            </p>
          </Field>
        )}

        <Field label="画像">
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="text-sm" />
          {previewUrl && (
            <img src={previewUrl} alt="プレビュー" className="mt-2 w-40 rounded border border-gray-200" />
          )}
        </Field>

        {error && <div className="text-sm text-red-600">追加に失敗しました: {error}</div>}

        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {submitting ? '追加中…' : '追加して入力へ進む'}
        </button>
      </form>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-bold text-gray-500">{label}</div>
      {children}
    </div>
  )
}
