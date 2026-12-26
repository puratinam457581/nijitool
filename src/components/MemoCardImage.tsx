// 端末に保存したカード画像（小）を出す。大きさは呼ぶ側の className で決める
import { useEffect, useState } from 'react'
import { getImageUrl } from '../lib/images'

export function MemoCardImage({ image, name, className = 'h-[78px] w-14' }: { image?: string; name: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    if (image) void getImageUrl(image, 'small').then((next) => { if (!cancelled) setUrl(next) })
    return () => { cancelled = true }
  }, [image])
  return (
    <div className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-[4%] bg-sky-light`}>
      {url && <img src={url} alt={name} className="max-h-full max-w-full object-contain" />}
    </div>
  )
}
