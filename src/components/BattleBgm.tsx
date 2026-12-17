import { Music2 } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'

const audioExtension = /\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|webm)$/i
const filePath = (file: File) => file.webkitRelativePath || file.name
const buttonStyle = 'rounded-lg border border-border bg-surface px-3 py-2 text-sm font-bold text-primary hover:bg-sky-light'
const lateGameThreshold = 5

export function BattleBgm({ rainbowCount, controlsHost }: { rainbowCount: number; controlsHost: HTMLDivElement | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const wantsPlayback = useRef(false)
  const [files, setFiles] = useState<File[]>([])
  const [openingIndex, setOpeningIndex] = useState(0)
  const [lateIndex, setLateIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(35)
  const [message, setMessage] = useState('')
  const isLateTrack = rainbowCount >= lateGameThreshold && lateIndex >= 0
  const track = files[isLateTrack ? lateIndex : openingIndex]

  useEffect(() => {
    const player = audio.current
    if (!player || !track) return
    const url = URL.createObjectURL(track)
    player.src = url
    if (wantsPlayback.current) {
      void player.play().catch(error => {
        if (player.getAttribute('src') !== url || (error instanceof DOMException && error.name === 'AbortError')) return
        wantsPlayback.current = false
        setMessage('曲を切り替えられませんでした。「再生」を押すか、別の曲を選んでください。')
      })
    }
    return () => {
      player.pause()
      player.removeAttribute('src')
      player.load()
      URL.revokeObjectURL(url)
    }
  }, [track])

  useEffect(() => {
    if (audio.current) audio.current.volume = volume / 100
  }, [volume])

  function openFolder() {
    const picker = folderInput.current
    if (picker && 'webkitdirectory' in picker) {
      picker.webkitdirectory = true
      picker.click()
    } else {
      setMessage('このブラウザではフォルダを選べません。「音楽ファイルを選ぶ」を使ってください。')
    }
  }

  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const next = Array.from(input.files ?? []).filter(file => file.type.startsWith('audio/') || audioExtension.test(file.name))
      .sort((a, b) => filePath(a).localeCompare(filePath(b), 'ja', { numeric: true }))
    input.value = ''
    if (!next.length) {
      setMessage('再生できる候補が見つかりませんでした。MP3などの音楽ファイルを選んでください。')
      return
    }
    setFiles(next)
    setOpeningIndex(0)
    setLateIndex(input === fileInput.current && next.length === 2 ? 1 : -1)
    setPlaying(false)
    setMessage('')
  }

  async function togglePlayback() {
    const player = audio.current
    if (!player || !track) return
    if (!player.paused) {
      wantsPlayback.current = false
      player.pause()
      return
    }
    setMessage('')
    wantsPlayback.current = true
    try {
      await player.play()
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        wantsPlayback.current = false
        setMessage('このファイルを再生できませんでした。別の曲を選んでください。')
      }
    }
  }

  return <>
    {controlsHost && createPortal(<button type="button" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog"
      className="hidden shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-sm font-bold text-primary lg:flex">
      <Music2 className="size-4" aria-hidden="true" /> {playing ? 'BGM再生中' : 'BGM'}
    </button>, controlsHost)}
    <audio ref={audio} data-bgm-track={track ? isLateTrack ? 'late' : 'opening' : undefined}
      loop preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => {
        if (!audio.current?.getAttribute('src')) return
        wantsPlayback.current = false
        setPlaying(false)
        setMessage('このファイルを再生できませんでした。別の曲を選んでください。')
      }} />
    <dialog ref={dialog} aria-label="対戦のBGM"
      className="fixed inset-0 m-auto w-[min(28rem,90vw)] rounded-xl border border-border bg-surface p-5 text-text-main shadow-xl backdrop:bg-primary/55">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-primary">対戦のBGM</h2>
        <button type="button" className={buttonStyle} onClick={() => dialog.current?.close()}>閉じる</button>
      </div>
      <p className="mt-2 text-sm text-text-muted">選んだ曲はこのブラウザ内で繰り返し再生します。</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={buttonStyle} onClick={openFolder}>フォルダを選ぶ</button>
        <button type="button" className={buttonStyle} onClick={() => fileInput.current?.click()}>音楽ファイルを選ぶ</button>
      </div>
      <input ref={folderInput} hidden type="file" aria-label="BGMフォルダ" onChange={chooseFiles} />
      <input ref={fileInput} hidden type="file" accept="audio/*,.mp3,.wav,.ogg,.oga,.opus,.m4a,.aac,.flac,.webm"
        multiple aria-label="BGMファイル" onChange={chooseFiles} />
      {track && <>
        <label className="mt-4 grid gap-1 text-sm font-bold">
          通常の曲
          <select className="min-w-0 rounded-md border border-border bg-background p-2 font-normal" value={openingIndex} onChange={event => {
            const next = Number(event.target.value)
            setOpeningIndex(next)
            if (next === lateIndex) setLateIndex(-1)
            setMessage('')
          }}>
            {files.map((file, i) => <option key={i} value={i}>{filePath(file)}</option>)}
          </select>
        </label>
        <label className="mt-3 grid gap-1 text-sm font-bold">
          終盤の曲（任意）
          <select className="min-w-0 rounded-md border border-border bg-background p-2 font-normal" value={lateIndex} onChange={event => {
            setLateIndex(Number(event.target.value))
            setMessage('')
          }}>
            <option value={-1}>通常の曲を続ける</option>
            {files.map((file, i) => i !== openingIndex && <option key={i} value={i}>{filePath(file)}</option>)}
          </select>
        </label>
        {lateIndex >= 0 && <p className="mt-2 text-xs text-text-muted">
          どちらかのにじエリアが{lateGameThreshold}枚になったら終盤の曲に切り替わります。
        </p>}
        <p className="mt-3 truncate text-sm text-text-muted" title={filePath(track)}>
          {isLateTrack ? '終盤' : '通常'}の曲 · {track.name}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <button type="button" className={buttonStyle} onClick={() => void togglePlayback()}>{playing ? '一時停止' : '再生'}</button>
          <label className="grid flex-1 gap-1 text-sm font-bold">
            音量 {volume}%
            <input type="range" min="0" max="100" value={volume} onChange={event => setVolume(Number(event.target.value))} />
          </label>
        </div>
      </>}
      {message && <p role="status" className="mt-3 text-sm text-error">{message}</p>}
    </dialog>
  </>
}
