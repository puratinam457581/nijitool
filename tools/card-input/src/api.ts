// /api/... を呼ぶだけの薄いラッパー
import type {
  Candidates,
  Card,
  CardClass,
  CardType,
  Color,
  DeployResult,
  InputStatus,
  LiverCandidate,
  PrintingKind,
  ProductDetail,
  ProductSummary,
} from './types'

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? `${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<T>
}

export function fetchProducts(): Promise<ProductSummary[]> {
  return request('/api/products')
}

export function fetchProductDetail(code: string): Promise<ProductDetail> {
  return request(`/api/products/${encodeURIComponent(code)}`)
}

export function saveCard(code: string, card: Card, previous?: Card): Promise<void> {
  return request(`/api/products/${encodeURIComponent(code)}/cards/${encodeURIComponent(card.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...card, previous }),
  })
}

export function deleteCard(code: string, cardId: string): Promise<void> {
  return request(`/api/products/${encodeURIComponent(code)}/cards/${encodeURIComponent(cardId)}`, {
    method: 'DELETE',
  })
}

export function saveStatus(code: string, cardId: string, status: InputStatus): Promise<void> {
  return request(`/api/products/${encodeURIComponent(code)}/status/${encodeURIComponent(cardId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(status),
  })
}

export function addCardImage(
  code: string,
  payload: { cardId: string; type: CardType; classes: CardClass[]; printingKind: PrintingKind; imageBase64: string },
): Promise<{ ok: true; cardId: string; created: boolean }> {
  return request(`/api/products/${encodeURIComponent(code)}/card-images`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

/** カラーカード専用のイラスト追加。`printingId`を指定すればその番号の画像を差し替える */
export function addColorCardImage(
  code: string,
  payload: { cardId: string; color: Color; imageBase64: string; printingId?: string },
): Promise<{ ok: true; cardId: string; printingId: string; created: boolean }> {
  return request(`/api/products/${encodeURIComponent(code)}/color-card-images`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function fetchCandidates(): Promise<Candidates> {
  return request('/api/candidates')
}

export function addLiverCandidate(candidate: LiverCandidate): Promise<LiverCandidate[]> {
  return request('/api/candidates/livers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(candidate),
  })
}

export function addTagCandidate(tag: string): Promise<string[]> {
  return request('/api/candidates/tags', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag }),
  })
}

export function addBracketTemplate(label: string, kind: 'fixed' | 'trigger'): Promise<Candidates['bracketTemplates']> {
  return request('/api/candidates/bracket-templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label, kind }),
  })
}

export function removeBracketTemplate(label: string): Promise<Candidates['bracketTemplates']> {
  return request(`/api/candidates/bracket-templates/${encodeURIComponent(label)}`, { method: 'DELETE' })
}

export async function fetchTagsForName(name: string): Promise<string[] | null> {
  const result = await request<{ tags: string[] | null }>(`/api/name-tags/${encodeURIComponent(name)}`)
  return result.tags
}

export function deploy(password: string): Promise<DeployResult> {
  return request('/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  })
}

export function rawImageUrl(code: string, printingId: string): string {
  return `/raw-image/${encodeURIComponent(code)}/${encodeURIComponent(printingId)}`
}

export function createProduct(payload: { code: string; name: string; releaseDate: string }): Promise<ProductSummary> {
  return request('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function updateProductMeta(code: string, payload: { name: string; releaseDate: string }): Promise<ProductSummary> {
  return request(`/api/products/${encodeURIComponent(code)}/meta`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function uploadCoverImage(code: string, imageBase64: string): Promise<{ ok: true }> {
  return request(`/api/products/${encodeURIComponent(code)}/cover`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64 }),
  })
}

/** 画像を差し替えても同じURLになるため、キャッシュを避ける印としてversionを付ける */
export function coverImageUrl(code: string, version: number): string {
  return `/raw-cover/${encodeURIComponent(code)}?v=${version}`
}
