import { useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { coverImageUrl, updateProductMeta, uploadCoverImage } from '../api.ts'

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

export function ProductEditScreen({
  code,
  initialName,
  initialReleaseDate,
  onBack,
  onSaved,
}: {
  code: string
  initialName: string
  initialReleaseDate: string
  onBack: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(initialName)
  const [releaseDate, setReleaseDate] = useState(initialReleaseDate)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [coverVersion, setCoverVersion] = useState(0)
  const [coverLoadFailed, setCoverLoadFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = !!name.trim() && !!releaseDate.trim() && !submitting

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
      await updateProductMeta(code, { name: name.trim(), releaseDate: releaseDate.trim() })
      if (file) {
        const imageBase64 = await readFileAsBase64(file)
        await uploadCoverImage(code, imageBase64)
        setCoverLoadFailed(false)
        setCoverVersion((v) => v + 1)
        setFile(null)
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return null
        })
      }
      onSaved()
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
        <h1 className="text-sm font-bold text-gray-500">{code} を編集</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="商品名">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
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

        <Field label="パッケージ画像">
          <div className="mb-2">
            <div className="mb-1 text-xs text-gray-400">現在の画像</div>
            {coverLoadFailed ? (
              <p className="text-xs text-gray-400">未設定（商品選択画面では仮の色ブロックで表示されます）</p>
            ) : (
              <img
                src={coverImageUrl(code, coverVersion)}
                alt="現在のパッケージ画像"
                className="w-40 rounded border border-gray-200"
                onError={() => setCoverLoadFailed(true)}
              />
            )}
          </div>
          <input type="file" accept="image/*" onChange={handleFileChange} className="text-sm" />
          {previewUrl && (
            <img src={previewUrl} alt="新しい画像のプレビュー" className="mt-2 w-40 rounded border border-gray-200" />
          )}
        </Field>

        {error && <div className="text-sm text-red-600">保存に失敗しました: {error}</div>}

        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {submitting ? '保存中…' : '保存する'}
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
