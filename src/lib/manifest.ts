import type { Manifest } from '../types/manifest'

export async function fetchManifest(): Promise<Manifest> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/manifest.json`, { cache: 'no-store' })
  if (!res.ok) {
    throw new Error(`カードデータの取得に失敗しました (HTTP ${res.status})`)
  }
  return (await res.json()) as Manifest
}
