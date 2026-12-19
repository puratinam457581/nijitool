import { useEffect, useMemo, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import { ScreenSkeleton } from '../components/ScreenSkeleton'
import { ArrowLeft, ArrowRight, ClipboardPaste, Layers, Maximize, Minimize, Swords } from 'lucide-react'
import { BattleBoard } from '../components/BattleBoard'
import { BattleBgm } from '../components/BattleBgm'
import { BattleCardImage, indexedBattleImage, type BattleImageSource } from '../components/BattleCardImage'
import { COLOR_BG } from '../lib/cardLabels'
import { beginBattle, dispatch } from '../lib/battle/engine'
import { deckProblems, type Session, type Side } from '../lib/battle/state'
import { decodeDeck } from '../lib/deckCode'
import { db } from '../lib/db'
import { listDecks } from '../lib/decks'
import type { Card } from '../types/card'
import type { Deck } from '../types/deck'

interface BattleSetupProps {
  cards: Card[]
  decks: Deck[]
  local?: boolean
  imageSource?: BattleImageSource
}

async function enterBattleFullscreen(element: HTMLElement | null) {
  if (element && document.fullscreenElement !== element && element.requestFullscreen) {
    await element.requestFullscreen().catch(() => {})
  }
}

async function exitBattleFullscreen(element: HTMLElement | null) {
  if (element && document.fullscreenElement === element) {
    await document.exitFullscreen().catch(() => {})
  }
}

export function BattleSetup({ cards, decks, local = false, imageSource }: BattleSetupProps) {
  const screen = useRef<HTMLDivElement>(null)
  const [selection, setSelection] = useState<[string, string]>(['', ''])
  const [displayNames, setDisplayNames] = useState<[string, string]>(['', ''])
  const [imported, setImported] = useState<Deck[]>([])
  const [code, setCode] = useState('')
  const [first, setFirst] = useState<Side>(0)
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [bgmControlsHost, setBgmControlsHost] = useState<HTMLDivElement | null>(null)
  const choices = useMemo(() => [...decks, ...imported].map((deck) => ({ deck, problems: deckProblems(deck, cards) })), [decks, imported, cards])
  const eligible = choices.filter(({ problems }) => !problems.length)
  const blocked = choices.filter(({ problems }) => problems.length)

  function defaultDisplayName(deck: Deck) {
    return imported.includes(deck) ? cards.find((card) => card.id === deck.channelId)?.name ?? deck.name : deck.name
  }

  useEffect(() => {
    const element = screen.current
    const sync = () => setFullscreen(document.fullscreenElement === element)
    document.addEventListener('fullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      void exitBattleFullscreen(element)
    }
  }, [])

  function addDeck() {
    const decoded = decodeDeck(code.trim().replace(/^.*#deck=/, ''))
    if (!decoded || !decoded.name || !decoded.channelId || !decoded.cards.length) {
      setError('デッキコードを確認してください。')
      return
    }
    if (imported.some((deck) => deck.id === code.trim())) {
      setError('このデッキは追加済みです。')
      return
    }
    const deck = { ...decoded, id: code.trim(), memo: '', createdAt: '', updatedAt: '' }
    setImported([...imported, deck])
    if (!deckProblems(deck, cards).length) {
      setSelection(([a, b]) => !a ? [deck.id, b] : !b ? [a, deck.id] : [a, b])
    }
    setCode('')
    setError('')
  }

  async function start(startingSide = first) {
    const element = screen.current
    const chosen = selection.map((id) => choices.find(({ deck }) => deck.id === id)?.deck)
    if (!chosen[0] || !chosen[1] || checking) return
    // ブラウザーの全画面要求はクリックから直接行う。保存済みデータを読むまで待つと許可されない場合がある。
    const enteringFullscreen = enterBattleFullscreen(element)
    setError('')
    setChecking(true)
    try {
      // 公開版は開始時にも保存済みの最新データを読み、準備画面と同じ判定を通す。
      const latestCards = local ? cards : await db.cards.toArray()
      const selected = await Promise.all(chosen.map((deck) => local || imported.includes(deck!) ? deck! : db.decks.get(deck!.id)))
      if (!selected[0] || !selected[1]) throw new Error('保存済みデッキが見つかりません。画面を開き直してください。')
      const [left, right] = selected
      setSession(beginBattle([
        { ...left, name: displayNames[0].trim() || defaultDisplayName(left) },
        { ...right, name: displayNames[1].trim() || defaultDisplayName(right) },
      ], latestCards, startingSide, crypto.getRandomValues(new Uint32Array(1))[0]))
      setFirst(startingSide)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      void enteringFullscreen.then(() => exitBattleFullscreen(element))
    } finally {
      setChecking(false)
    }
  }

  const ready = selection.every((id) => eligible.some(({ deck }) => deck.id === id))

  function deckSelect(index: number, value: string) {
    return <label className="grid min-w-0 gap-1 text-sm font-bold">
      デッキ{index + 1}
      <select value={value} onChange={(event) => {
        const next: [string, string] = [...selection]
        next[index] = event.target.value
        setSelection(next)
        setDisplayNames(([a, b]) => index === 0 ? ['', b] : [a, ''])
      }} className="min-w-0 rounded-lg border border-border bg-background p-2 font-normal">
        <option value="">デッキを選ぶ</option>
        {eligible.map(({ deck }) => {
          const name = defaultDisplayName(deck)
          const duplicate = eligible.some((entry) => entry.deck.id !== deck.id && defaultDisplayName(entry.deck) === name)
          return <option key={deck.id} value={deck.id}>{duplicate && name !== deck.name ? name + ' · ' + deck.name : name}</option>
        })}
      </select>
    </label>
  }

  function displayNameInput(index: number, deck: Deck) {
    return <label className="grid gap-1 text-sm font-bold">
      デッキ{index + 1}の表示名
      <input value={displayNames[index]} placeholder={defaultDisplayName(deck)} maxLength={30}
        onChange={(event) => {
          const next: [string, string] = [...displayNames]
          next[index] = event.target.value
          setDisplayNames(next)
        }} className="min-w-0 rounded-lg border border-border bg-background p-2 font-normal" />
    </label>
  }

  return (
    <div ref={screen} data-battle-design={local ? undefined : 'main'} data-battle-playing={session ? 'true' : undefined}
      className={(session ? 'flex min-h-full w-full flex-col px-2 py-2 lg:px-3' : 'mx-auto max-w-screen-2xl p-4')
        + ' [&:fullscreen]:flex [&:fullscreen]:h-full [&:fullscreen]:w-full [&:fullscreen]:max-w-none [&:fullscreen]:flex-col [&:fullscreen]:overflow-auto [&:fullscreen]:bg-background'}>
      <div className={'flex items-center gap-2' + (!local ? session ? ' battle-toolbar' : ' battle-hero' : '')}>
        {!local && !session && <div className="battle-hero-art" aria-hidden="true">
          <span /><span /><span><Swords /></span>
        </div>}
        {session && <button type="button" className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-sm"
          onClick={() => {
            if (!session.state.winner && !window.confirm('対戦を終了して準備に戻りますか？')) return
            setSession(undefined)
            void exitBattleFullscreen(screen.current)
          }}>
          <ArrowLeft className="size-4" />準備に戻る
        </button>}
        <div className={!local && !session ? 'battle-hero-copy' : undefined}>
          {!local && !session && <div className="battle-spectrum" aria-hidden="true">
            {Object.entries(COLOR_BG).map(([color, background]) => <span key={color} className={background} />)}
          </div>}
          <h1 className={'flex items-center gap-2 font-bold ' + (session ? 'text-base' : 'text-2xl')}>
            <Swords className="size-5 text-primary" aria-hidden="true" />一人回し
          </h1>
          {!local && !session && <p>2つのデッキを選び、両側を操作して対戦を練習できます。</p>}
        </div>
        {session && <button type="button" disabled={checking} className="rounded border border-border px-2 py-1 text-sm" onClick={() => {
          if (session.state.winner || window.confirm('現在の対戦を終了し、先攻と後攻を入れ替えて再戦しますか？')) void start(first === 0 ? 1 : 0)
        }}>先後を替えて再戦</button>}
        {session && document.fullscreenEnabled && (
          <button type="button" onClick={() => void (fullscreen ? exitBattleFullscreen(screen.current) : enterBattleFullscreen(screen.current))}
            className="ml-auto flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-sm">
            {fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            {fullscreen ? '全画面を解除' : '全画面表示'}
          </button>
        )}
      </div>
      <p className="mt-3 rounded-lg border border-border bg-surface p-3 text-sm lg:hidden">一人回しの盤面はPC向けです。PCのブラウザーで開いてください。</p>
      <div className={'mt-3 hidden ' + (session ? 'lg:flex lg:flex-1 lg:flex-col' : 'lg:block')}>
        {session ? <BattleBoard session={session} fillHeight onCommand={(command) => setSession((current) => current && dispatch(current, command))} imageSource={imageSource} /> :
          <div className={'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.7fr)]' + (!local ? ' battle-preparation' : '')}>
            <section className="space-y-4 rounded-xl border border-border bg-surface p-5">
              <h2 className="text-lg font-bold">対戦準備</h2>
              {local ? <>
              <div className="grid grid-cols-2 gap-4">
                {selection.map((value, index) => <div key={index}>{deckSelect(index, value)}</div>)}
              </div>
              {selection.some(Boolean) && <div className="grid grid-cols-2 gap-4">
                {selection.map((value, index) => {
                  const deck = eligible.find((entry) => entry.deck.id === value)?.deck
                  return deck && <div key={index}>{displayNameInput(index, deck)}</div>
                })}
              </div>}
              </> : <div className="battle-matchup">
                <span className="battle-versus" aria-hidden="true">VS</span>
                {selection.map((value, index) => {
                  const deck = eligible.find((entry) => entry.deck.id === value)?.deck
                  const channel = cards.find((card) => !!deck && card.id === deck.channelId)
                  return <section key={index} className="battle-deck" data-first={first === index}>
                    <div className="battle-deck-preview">
                      <span className="battle-deck-order">{first === index ? '先攻' : '後攻'}</span>
                      <div className="battle-channel-preview" aria-hidden="true">
                        {channel ? <BattleCardImage card={channel}
                          piece={{ printingId: deck?.channelPrintingId ?? undefined, rested: false }}
                          source={imageSource ?? indexedBattleImage} /> : <Layers className="size-7" />}
                      </div>
                      <p>{channel?.name ?? 'デッキ未選択'}</p>
                    </div>
                    {deckSelect(index, value)}
                    {deck && displayNameInput(index, deck)}
                  </section>
                })}
              </div>}
              <fieldset className="space-y-1">
                <legend className="mb-1 text-sm font-bold">先攻</legend>
                <div className={'flex gap-4' + (!local ? ' battle-first-options' : '')}>
                  <button type="button" className="text-sm underline" onClick={() => setFirst(crypto.getRandomValues(new Uint8Array(1))[0] % 2 as Side)}>先攻を抽選</button>
                  {([0, 1] as const).map((side) => <label className="flex items-center gap-2 text-sm" key={side}>
                    <input name="first" type="radio" checked={first === side} onChange={() => setFirst(side)} />デッキ{side + 1}
                  </label>)}
                </div>
              </fieldset>
              <p className="text-sm text-text-muted">両側に7色のカラーカードを1枚ずつ用意します。対戦を始めると先攻から引き直しを選べます。</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={!ready || checking}
                  onClick={() => void start()} className={'rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-40' + (!local ? ' battle-start' : '')}>
                  対戦を開始{!local && <ArrowRight className="size-4" aria-hidden="true" />}
                </button>
                <div ref={setBgmControlsHost} />
              </div>
            </section>
            <div className="space-y-3">
              <section className="space-y-2 rounded-xl border border-border bg-surface p-4">
                <label htmlFor="battle-deck-code" className={'text-sm font-bold ' + (local ? 'block' : 'flex items-center gap-2')}>
                  {!local && <ClipboardPaste className="size-5 shrink-0 text-secondary" aria-hidden="true" />}デッキコードから対戦候補に追加
                </label>
                <textarea id="battle-deck-code" rows={3} value={code} onChange={(event) => setCode(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background p-2 text-sm" />
                <button type="button" disabled={!code.trim()} onClick={addDeck} className="rounded border border-border px-3 py-1.5 text-sm font-bold disabled:opacity-40">候補に追加</button>
              </section>
              {blocked.length > 0 && <section className="rounded-xl border border-border bg-surface p-4">
                <h2 className="mb-2 text-sm font-bold">対戦に使えないデッキ（{blocked.length}）</h2>
                {blocked.map(({ deck, problems }) => <details key={deck.id} className="border-t border-border py-2 text-sm">
                  <summary className="cursor-pointer">{deck.name}</summary>
                  <ul className="ml-5 list-disc whitespace-normal text-text-muted">{problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>
                </details>)}
              </section>}
            </div>
            {error && <p role="alert" className="whitespace-pre-line rounded border border-warning bg-surface p-3 text-sm">{error}</p>}
          </div>}
      </div>
      {session && <footer className="sticky bottom-0 z-10 hidden shrink-0 justify-end border-t border-border bg-background/95 px-2 py-1 lg:flex">
        <div ref={setBgmControlsHost} />
      </footer>}
      <BattleBgm controlsHost={bgmControlsHost}
        rainbowCount={session ? Math.max(...session.state.players.map(player => player.zones.rainbow.length)) : 0} />
    </div>
  )
}

export function BattleScreen() {
  const [data, setData] = useState<{ cards: Card[]; decks: Deck[] }>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const subscription = liveQuery(() => Promise.all([db.cards.toArray(), listDecks()])).subscribe({
      next: ([cards, decks]) => setData({ cards, decks }),
      error: () => setError(true),
    })
    return () => subscription.unsubscribe()
  }, [])
  return <div className="h-full overflow-auto bg-background">
    {data ? <BattleSetup {...data} /> : error ? <p role="alert" className="p-4">対戦用データの読み込みに失敗しました。</p> : <ScreenSkeleton />}
  </div>
}

