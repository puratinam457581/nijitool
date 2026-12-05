// 起動時のデータ読み込みの状態管理（確認中→パスワード待ち→読み込み中→準備完了／エラー）
import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../lib/db'
import { fetchManifest } from '../lib/manifest'
import {
  deriveAndStoreKey,
  hasStoredCards,
  syncCardData,
  tryUseStoredKey,
  type LoadProgress,
} from '../lib/dataLoader'
import type { Manifest } from '../types/manifest'

export type PasswordReason = 'first' | 'key-invalid' | 'key-cleared'

export type BootstrapState =
  | { phase: 'checking' }
  | { phase: 'password'; reason: PasswordReason; passwordError: boolean }
  | { phase: 'loading'; progress: LoadProgress }
  | { phase: 'ready'; cardCount: number }
  | { phase: 'error'; message: string; canUsePrevious: boolean }

export function useCardDataBootstrap() {
  const [state, setState] = useState<BootstrapState>({ phase: 'checking' })
  const manifestRef = useRef<Manifest | null>(null)

  const proceedLoad = useCallback(async (key: CryptoKey, manifest: Manifest) => {
    setState({ phase: 'loading', progress: { done: 0, total: manifest.products.length, label: '' } })
    try {
      const cardCount = await syncCardData(key, manifest, (progress) => {
        setState({ phase: 'loading', progress })
      })
      setState({ phase: 'ready', cardCount })
    } catch (error) {
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : '読み込みに失敗しました',
        canUsePrevious: await hasStoredCards(),
      })
    }
  }, [])

  const start = useCallback(async () => {
    setState({ phase: 'checking' })
    let manifest: Manifest
    try {
      manifest = await fetchManifest()
    } catch (error) {
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : 'カードデータを取得できませんでした',
        canUsePrevious: await hasStoredCards(),
      })
      return
    }
    manifestRef.current = manifest

    const storedKey = await tryUseStoredKey(manifest)
    if (storedKey) {
      await proceedLoad(storedKey, manifest)
      return
    }

    const reason: PasswordReason = (await hasStoredCards())
      ? ((await db.deviceKey.get('main')) ? 'key-invalid' : 'key-cleared')
      : 'first'
    setState({ phase: 'password', reason, passwordError: false })
  }, [proceedLoad])

  useEffect(() => {
    start()
  }, [start])

  const submitPassword = useCallback(
    async (password: string) => {
      const manifest = manifestRef.current
      if (!manifest) return
      const key = await deriveAndStoreKey(password, manifest)
      if (!key) {
        setState((prev) =>
          prev.phase === 'password' ? { ...prev, passwordError: true } : prev,
        )
        return
      }
      await proceedLoad(key, manifest)
    },
    [proceedLoad],
  )

  const useLocalData = useCallback(async () => {
    setState({ phase: 'ready', cardCount: await db.cards.count() })
  }, [])

  return { state, submitPassword, retry: start, useLocalData }
}
