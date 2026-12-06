import { useState } from 'react'
import type { FormEvent } from 'react'
import { deploy } from '../api.ts'
import type { DeployResult } from '../types'

export function DeployScreen({ onBack }: { onBack: () => void }) {
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DeployResult | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!password) return
    setSubmitting(true)
    setError(null)
    setResult(null)
    try {
      const r = await deploy(password)
      setResult(r)
      setPassword('')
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
        <h1 className="text-sm font-bold text-gray-500">本番に反映</h1>
      </div>

      <p className="mb-4 text-sm text-gray-600">
        private-data/products/ の内容を暗号化してpublic/data/に書き出し、その変更をコミット・pushまで自動で行います。本物のパスワードを入力してください。
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="パスワード"
          autoFocus
          className="w-full rounded border border-gray-300 px-2 py-1"
        />
        <button
          type="submit"
          disabled={!password || submitting}
          className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {submitting ? '反映中…' : '反映する'}
        </button>
      </form>

      {error && <div className="mt-4 text-sm text-red-600">反映に失敗しました: {error}</div>}

      {result && (
        <div className="mt-4 rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          <div>版: {result.version}</div>
          <div>弾: {result.products.map((p) => `${p.id}(${p.cardCount}枚)`).join('・')}</div>
          <div className="mt-1">
            {result.committed
              ? 'コミット・pushしました。GitHub Actionsのデプロイが終わると本番サイトに反映されます。'
              : '変更がありませんでした（データは既に最新です）。'}
          </div>
        </div>
      )}
    </div>
  )
}
