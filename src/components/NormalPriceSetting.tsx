// 設定：★の付かないノーマル（N）の単価。単価と一緒に保存するので、端末間でそろう
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db } from '../lib/db'
import { NORMAL_PRICE_KEY, NORMAL_RARITY_PRICE, setCardPrice } from '../lib/shoppingList'
import { PriceInput } from './PriceInput'

export function NormalPriceSetting() {
  const [price, setPrice] = useState(NORMAL_RARITY_PRICE)
  useEffect(() => {
    const subscription = liveQuery(() => db.cardPrices.get(NORMAL_PRICE_KEY))
      .subscribe((row) => setPrice(row?.price ?? NORMAL_RARITY_PRICE))
    return () => subscription.unsubscribe()
  }, [])

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-text-muted">
        買い物メモで、★の付かないノーマル（N）に入る金額です。カードごとに打ち直した金額はそのまま使います。空にすると{NORMAL_RARITY_PRICE}円に戻ります。
      </p>
      <div className="flex items-center gap-2 text-sm text-text-muted">
        <PriceInput price={price} target={NORMAL_PRICE_KEY} onChange={(_, value) => void setCardPrice(NORMAL_PRICE_KEY, value)} label="ノーマルの単価" />
        <span>円</span>
      </div>
    </div>
  )
}
