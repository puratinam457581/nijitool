import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { CLASS_LABEL, PRINTING_KIND_LABEL, TYPE_LABEL } from '../../../../src/lib/cardLabels.ts'
import { addCardImage } from '../api.ts'
import type { CardClass, CardType, PrintingKind } from '../types'

const ALL_TYPES: CardType[] = ['liver', 'event', 'stage', 'channel']
const ALL_CLASSES: CardClass[] = ['sol', 'luna', 'comet', 'stella']
const ALL_PRINTING_KINDS: PrintingKind[] = ['normal', 'parallel', 'special', 'specialSigned']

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
  const [code, setCode] = useState(productCodes[0] ?? '')
  const [cardId, setCardId] = useState('')
  const [type, setType] = useState<CardType>('liver')
  const [cardClass, setCardClass] = useState<CardClass>('sol')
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

  const canSubmit = !!normalizedCode && !!normalizedCardId && !cardIdError && !!file && !submitting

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
      const result = await addCardImage(normalizedCode, {
        cardId: normalizedCardId,
        type,
        class: cardClass,
        printingKind,
        imageBase64,
      })
      onCreated(normalizedCode, result.cardId)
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
          <input
            list="product-code-candidates"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="例: BP01"
            className="w-48 rounded border border-gray-300 px-2 py-1"
          />
          <datalist id="product-code-candidates">
            {productCodes.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <p className="mt-1 text-xs text-gray-400">まだ無いコードを入れると、新しい商品として作られます</p>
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

        <Field label="クラス">
          <select
            value={cardClass}
            onChange={(e) => setCardClass(e.target.value as CardClass)}
            className="rounded border border-gray-300 px-2 py-1"
          >
            {ALL_CLASSES.map((c) => (
              <option key={c} value={c}>
                {CLASS_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>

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
            既にあるカードにパラレル等を追加するときは、同じカード番号・違う印刷違いの種類で送信してください
          </p>
        </Field>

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
