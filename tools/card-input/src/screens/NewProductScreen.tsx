import { useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { SERIES_LABEL, seriesKeyOf } from '../../../../src/lib/productSeries.ts'
import { createProduct, uploadCoverImage } from '../api.ts'

const CUSTOM_SERIES = '__custom__'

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

/** 分類（シリーズ符号）の既存コードから、次の商品コードを組み立てる（例: BP01,BP02 → BP03） */
function nextCodeFor(seriesKey: string, existingCodes: string[]): string {
  const sameSeries = existingCodes.filter((code) => seriesKeyOf(code) === seriesKey)
  const numbers = sameSeries.map((code) => Number(code.slice(seriesKey.length).match(/^\d+/)?.[0] ?? '0'))
  const next = numbers.length > 0 ? Math.max(...numbers) + 1 : 1
  const digits = sameSeries.length > 0 ? (sameSeries[0].slice(seriesKey.length).match(/^\d+/)?.[0].length ?? 2) : 2
  return seriesKey + String(next).padStart(digits, '0')
}

export function NewProductScreen({
  productCodes,
  onBack,
  onCreated,
}: {
  productCodes: string[]
  onBack: () => void
  onCreated: (code: string) => void
}) {
  const knownSeriesKeys = useMemo(() => {
    const keys = new Set<string>(Object.keys(SERIES_LABEL))
    for (const productCode of productCodes) keys.add(seriesKeyOf(productCode))
    return [...keys].sort()
  }, [productCodes])

  const [seriesKey, setSeriesKey] = useState<string>(knownSeriesKeys[0] ?? CUSTOM_SERIES)
  const [customSeriesKey, setCustomSeriesKey] = useState('')
  const [code, setCode] = useState(() => nextCodeFor(knownSeriesKeys[0] ?? '', productCodes))
  const [codeTouched, setCodeTouched] = useState(false)
  const [name, setName] = useState('')
  const [releaseDate, setReleaseDate] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function applySeries(key: string) {
    if (codeTouched || !key) return
    setCode(nextCodeFor(key, productCodes))
  }

  function handleSeriesChange(next: string) {
    setSeriesKey(next)
    if (next !== CUSTOM_SERIES) applySeries(next)
  }

  function handleCustomSeriesChange(next: string) {
    setCustomSeriesKey(next)
    applySeries(next.trim().toUpperCase())
  }

  const normalizedCode = code.trim().toUpperCase()
  const codeError = normalizedCode && productCodes.includes(normalizedCode) ? '既にある商品コードです' : null
  const canSubmit = !!normalizedCode && !codeError && !!name.trim() && !!releaseDate.trim() && !submitting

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
    if (!canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      await createProduct({ code: normalizedCode, name: name.trim(), releaseDate: releaseDate.trim() })
      if (file) {
        const imageBase64 = await readFileAsBase64(file)
        await uploadCoverImage(normalizedCode, imageBase64)
      }
      onCreated(normalizedCode)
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
        <h1 className="text-sm font-bold text-gray-500">新しい商品を追加</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="分類">
          <select
            value={seriesKey}
            onChange={(e) => handleSeriesChange(e.target.value)}
            className="rounded border border-gray-300 px-2 py-1"
          >
            {knownSeriesKeys.map((key) => (
              <option key={key} value={key}>
                {SERIES_LABEL[key] ?? key}（{key}）
              </option>
            ))}
            <option value={CUSTOM_SERIES}>新しい分類…</option>
          </select>
          {seriesKey === CUSTOM_SERIES && (
            <input
              value={customSeriesKey}
              onChange={(e) => handleCustomSeriesChange(e.target.value)}
              placeholder="例: EX（アルファベット）"
              className="ml-2 w-32 rounded border border-gray-300 px-2 py-1"
            />
          )}
        </Field>

        <Field label="商品コード">
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              setCodeTouched(true)
            }}
            placeholder="例: BP02"
            className="w-40 rounded border border-gray-300 px-2 py-1 font-mono"
          />
          <p className="mt-1 text-xs text-gray-400">分類から自動で案内しますが、変更できます</p>
          {codeError && <p className="mt-1 text-xs text-red-600">{codeError}</p>}
        </Field>

        <Field label="商品名">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例: ブースターパック第2弾"
            className="w-72 rounded border border-gray-300 px-2 py-1"
          />
        </Field>

        <Field label="発売日">
          <input
            type="date"
            value={releaseDate}
            onChange={(e) => setReleaseDate(e.target.value)}
            className="rounded border border-gray-300 px-2 py-1"
          />
        </Field>

        <Field label="パッケージ画像（任意・後からでも追加できます）">
          <input type="file" accept="image/*" onChange={handleFileChange} className="text-sm" />
          {previewUrl && <img src={previewUrl} alt="プレビュー" className="mt-2 w-40 rounded border border-gray-200" />}
        </Field>

        {error && <div className="text-sm text-red-600">追加に失敗しました: {error}</div>}

        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {submitting ? '追加中…' : '商品を追加する'}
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
