import { useCallback, useEffect, useMemo, useState } from 'react'
import { ScreenSkeleton } from '../../../src/components/ScreenSkeleton'
import {
  deleteCard as deleteCardApi,
  fetchCandidates,
  fetchProductDetail,
  fetchProducts,
  saveCard,
  saveStatus as saveStatusApi,
} from './api.ts'
import { CardListScreen, INITIAL_CARD_LIST_STATE, type CardListState } from './screens/CardListScreen.tsx'
import { CardEditScreen } from './screens/CardEditScreen.tsx'
import { DeployScreen } from './screens/DeployScreen.tsx'
import { NewCardScreen } from './screens/NewCardScreen.tsx'
import { NewProductScreen } from './screens/NewProductScreen.tsx'
import { ProductEditScreen } from './screens/ProductEditScreen.tsx'
import { cardStatus } from './lib/cardStatus.ts'
import type { Candidates, Card, InputStatus, ProductDetail } from './types'
import { BattleSetup } from '../../../src/screens/BattleScreen.tsx'

type Screen =
  | { view: 'list' }
  | { view: 'edit'; code: string; cardId: string }
  | { view: 'new' }
  | { view: 'newProduct' }
  | { view: 'editProduct'; code: string }
  | { view: 'deploy' }
  | { view: 'battle' }

async function localBattleImage(card: Card, printingId: string): Promise<string | null> {
  return card.products[0] ? '/raw-image/' + encodeURIComponent(card.products[0]) + '/' + encodeURIComponent(printingId) : null
}

export default function App() {
  const [products, setProducts] = useState<ProductDetail[] | null>(null)
  const [candidates, setCandidates] = useState<Candidates | null>(null)
  const [screen, setScreen] = useState<Screen>({ view: 'list' })
  const [cardListState, setCardListState] = useState<CardListState>(INITIAL_CARD_LIST_STATE)
  const [loadError, setLoadError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    const summaries = await fetchProducts()
    const details = await Promise.all(summaries.map((s) => fetchProductDetail(s.code)))
    setProducts(details)
  }, [])

  const refreshCandidates = useCallback(async () => {
    setCandidates(await fetchCandidates())
  }, [])

  useEffect(() => {
    loadAll().catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))
    refreshCandidates().catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))
  }, [loadAll, refreshCandidates])

  useEffect(() => {
    if (screen.view !== 'list') return
    const refresh = () => loadAll().catch(error => setLoadError(String(error)))
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [screen.view, loadAll])

  const activeProduct = useMemo(() => {
    if (screen.view !== 'edit' || !products) return null
    return products.find((p) => p.code === screen.code) ?? null
  }, [screen, products])

  const activeCard = useMemo(() => {
    if (!activeProduct || screen.view !== 'edit') return null
    return activeProduct.cards.find((c) => c.id === screen.cardId) ?? null
  }, [activeProduct, screen])

  const activeEditProduct = useMemo(() => {
    if (screen.view !== 'editProduct' || !products) return null
    return products.find((p) => p.code === screen.code) ?? null
  }, [screen, products])

  const nextUnenteredCardId = useMemo(() => {
    if (!activeProduct || screen.view !== 'edit') return null
    const sorted = [...activeProduct.cards].sort((a, b) => a.id.localeCompare(b.id))
    const startIndex = sorted.findIndex((c) => c.id === screen.cardId)
    for (let offset = 1; offset <= sorted.length; offset++) {
      const candidate = sorted[(startIndex + offset) % sorted.length]
      if (cardStatus(candidate, activeProduct.status[candidate.id]) === 'unentered') return candidate.id
    }
    return null
  }, [activeProduct, screen])

  async function handleSave(code: string, card: Card, status: InputStatus) {
    const previous = products?.find(product => product.code === code)?.cards.find(item => item.id === card.id)
    await saveCard(code, card, previous)
    await saveStatusApi(code, card.id, status)
    setProducts((prev) =>
      prev?.map((p) =>
        p.code !== code
          ? p
          : {
              ...p,
              cards: p.cards.map((c) => (c.id === card.id ? card : c)),
              status: { ...p.status, [card.id]: status },
            },
      ) ?? null,
    )
  }

  async function handleDelete(code: string, cardId: string) {
    await deleteCardApi(code, cardId)
    setProducts((prev) => prev?.map((p) => (p.code !== code ? p : { ...p, cards: p.cards.filter((c) => c.id !== cardId) })) ?? null)
    setScreen({ view: 'list' })
  }

  async function handleSaveStatusOnly(code: string, cardId: string, status: InputStatus) {
    await saveStatusApi(code, cardId, status)
    setProducts((prev) =>
      prev?.map((p) => (p.code !== code ? p : { ...p, status: { ...p.status, [cardId]: status } })) ?? null,
    )
  }

  if (loadError) {
    return <div className="p-6 text-red-600">読み込みに失敗しました: {loadError}</div>
  }

  if (!products || !candidates) {
    return <ScreenSkeleton />
  }

  if (screen.view === 'new') {
    return (
      <NewCardScreen
        productCodes={products.map((p) => p.code)}
        onBack={() => setScreen({ view: 'list' })}
        onCreated={(code, cardId) => {
          void loadAll().then(() => setScreen({ view: 'edit', code, cardId }))
        }}
      />
    )
  }

  if (screen.view === 'newProduct') {
    return (
      <NewProductScreen
        productCodes={products.map((p) => p.code)}
        onBack={() => setScreen({ view: 'list' })}
        onCreated={() => {
          void loadAll().then(() => setScreen({ view: 'list' }))
        }}
      />
    )
  }

  if (screen.view === 'editProduct' && activeEditProduct) {
    return (
      <ProductEditScreen
        code={activeEditProduct.code}
        initialName={activeEditProduct.name}
        initialReleaseDate={activeEditProduct.releaseDate}
        onBack={() => setScreen({ view: 'list' })}
        onSaved={() => {
          void loadAll().then(() => setScreen({ view: 'list' }))
        }}
      />
    )
  }

  if (screen.view === 'deploy') {
    return <DeployScreen onBack={() => setScreen({ view: 'list' })} />
  }

  if (screen.view === 'battle') {
    return <main className="flex h-dvh flex-col overflow-hidden">
      <div className="shrink-0 px-3 pt-2">
        <button className="rounded border border-gray-300 px-3 py-1 text-sm" type="button" onClick={() => setScreen({ view: 'list' })}>カード一覧に戻る</button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <BattleSetup cards={products.flatMap((product) => product.cards)} decks={[]} local imageSource={localBattleImage} />
      </div>
    </main>
  }

  if (screen.view === 'edit' && activeProduct && activeCard) {
    return (
      <CardEditScreen
        key={`${activeProduct.code}:${activeCard.id}`}
        code={activeProduct.code}
        card={activeCard}
        catalog={products.flatMap(product => product.cards)}
        status={activeProduct.status[activeCard.id]}
        nextUnenteredCardId={nextUnenteredCardId}
        candidates={candidates}
        onRefreshCandidates={refreshCandidates}
        onSave={(card, status) => handleSave(activeProduct.code, card, status)}
        onSaveStatusOnly={(cardId, status) => handleSaveStatusOnly(activeProduct.code, cardId, status)}
        onDelete={(cardId) => handleDelete(activeProduct.code, cardId)}
        onBack={() => setScreen({ view: 'list' })}
        onNavigate={(cardId) => setScreen({ view: 'edit', code: activeProduct.code, cardId })}
      />
    )
  }

  return (
    <CardListScreen
      state={cardListState}
      setState={setCardListState}
      products={products}
      onOpenCard={(code, cardId) => setScreen({ view: 'edit', code, cardId })}
      onNewCard={() => setScreen({ view: 'new' })}
      onNewProduct={() => setScreen({ view: 'newProduct' })}
      onEditProduct={(code) => setScreen({ view: 'editProduct', code })}
      onDeploy={() => setScreen({ view: 'deploy' })}
      onBattle={() => setScreen({ view: 'battle' })}
    />
  )
}
