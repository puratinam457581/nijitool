// CONTENTS.md 5-16 ダイアログ：かんたん追加。デッキ編成の候補・デッキ内カードを、画像の下の操作で素早く増減する軽い小窓
// 2026-12-07: 右側の情報パネルを廃止し、カード画像を中心に圧縮したレイアウトに変更。
// 前後移動の矢印とカードの間の余白に、同じ大きさの−／＋ボタンを置き、現在のデッキ内枚数はカード下部のバッジで示す。
// 印刷違い（イラスト違い）は、文字のレアリティ表示ではなく小さな画像のサムネイルで選べるようにした
// 2026-12-07（再修正）: 前後のカードへ移動する矢印ボタンを廃止。−／＋ボタンはカードの下に置き、
// カード名は表示しない。空いたスペースには、カード下部に重ねていたデッキ内枚数の表示を移した
// 2026-12-07（さらに修正）: デッキ内枚数は、−／＋ボタンの間に1行で収める形に変更（省スペース）。
// スマホでも、画面下にくっつく小窓ではなく、PCと同じ浮いたポップアップで表示する（DialogのmobilePresentation="popup"）
// 2026-12-07（チャンネルカードでも使用）: deckContextを省略可にし、省略時（チャンネルカードなど、デッキ内枚数の概念が無いカード）は
// −／＋と枚数の行を表示しない（画像・印刷違い選択・「もっと詳しく」のみの軽い確認用ポップアップになる）
import { Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cardAspectRatio } from '../lib/cardLabels'
import { getImageUrl } from '../lib/images'
import type { Card, Printing } from '../types/card'
import type { DeckContext } from './CardDetailDialog'
import { Dialog } from './Dialog'

interface QuickAddPanelProps {
  card: Card
  /** 省略時は−／＋と枚数の行を表示しない（チャンネルカードなど、デッキ内枚数の概念が無いカード用） */
  deckContext?: DeckContext
  /** 最初に選んでおくイラスト。デッキで使っている印刷違いがあればそちらを優先する */
  initialPrintingId?: string
  onMoreDetail: () => void
  onClose: () => void
}

export function QuickAddPanel({ card, deckContext, initialPrintingId, onMoreDetail, onClose }: QuickAddPanelProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  // デッキに未追加（printingIdがない）でも印刷違いを選べるよう、見た目の選択はこちらの状態で持つ
  // （CardDetailDialogの同種の選択と同じ考え方）。カードが切り替わったら選び直しにする
  const [selectedPrintingId, setSelectedPrintingId] = useState(
    deckContext?.printingId ?? initialPrintingId ?? card.printings[0].printingId,
  )

  useEffect(() => {
    setSelectedPrintingId(deckContext?.printingId ?? initialPrintingId ?? card.printings[0].printingId)
  }, [card.id, deckContext?.printingId])

  const selectedPrinting = card.printings.find((p) => p.printingId === selectedPrintingId) ?? card.printings[0]

  useEffect(() => {
    let cancelled = false
    setImageUrl(null)
    void getImageUrl(selectedPrinting.image, 'large').then((url) => {
      if (!cancelled) setImageUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [selectedPrinting.image])

  const countControl = deckContext?.countControl
  const canRemove = (countControl?.count ?? 0) > 0
  const canAdd = countControl !== undefined && countControl.count < countControl.limit

  return (
    <Dialog ariaLabel={`${card.name}をかんたん追加`} onClose={onClose} maxWidthPx={440} mobilePresentation="popup">
      <div className="flex flex-col items-center gap-3 p-5 pt-10">
        <div
          className="w-full overflow-hidden rounded-[4%] shadow-[0_4px_10px_rgba(11,43,76,0.18)]"
          style={{ aspectRatio: cardAspectRatio(card.type) }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt={card.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-sky-light text-sm text-text-muted">
              画像なし
            </div>
          )}
        </div>

        {countControl && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={!canRemove}
              onClick={() => countControl.onChange(countControl.count - 1, selectedPrintingId)}
              aria-label="1枚減らす"
              className="flex size-10 items-center justify-center rounded-full border-2 border-primary text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="size-5" />
            </button>

            <p className="min-w-16 text-center font-display text-lg font-bold text-text-main">
              {countControl.count}/{countControl.limit}枚
            </p>

            <button
              type="button"
              disabled={!canAdd}
              onClick={() => countControl.onChange(countControl.count + 1, selectedPrintingId)}
              aria-label="1枚増やす"
              className="flex size-10 items-center justify-center rounded-full bg-primary text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-5" />
            </button>
          </div>
        )}

        {card.printings.length > 1 && (
          <PrintingThumbnails
            printings={card.printings}
            selectedPrintingId={selectedPrinting.printingId}
            onSelect={(printingId) => {
              setSelectedPrintingId(printingId)
              // すでにデッキに入っているカードなら、選び直しをその場で反映する
              if (deckContext?.printingId) deckContext.onPrintingChange(printingId)
            }}
          />
        )}

        <button type="button" onClick={onMoreDetail} className="text-sm font-bold text-secondary hover:underline">
          もっと詳しく
        </button>
      </div>
    </Dialog>
  )
}

/** イラスト違い（印刷違い）を小さな画像で選べる横一列（デッキメーカー参考） */
function PrintingThumbnails({
  printings,
  selectedPrintingId,
  onSelect,
}: {
  printings: Printing[]
  selectedPrintingId: string
  onSelect: (printingId: string) => void
}) {
  return (
    <div className="flex w-full flex-wrap justify-center gap-2">
      {printings.map((printing) => (
        <PrintingThumbnail
          key={printing.printingId}
          printing={printing}
          selected={printing.printingId === selectedPrintingId}
          onSelect={() => onSelect(printing.printingId)}
        />
      ))}
    </div>
  )
}

function PrintingThumbnail({
  printing,
  selected,
  onSelect,
}: {
  printing: Printing
  selected: boolean
  onSelect: () => void
}) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void getImageUrl(printing.image, 'small').then((url) => {
      if (!cancelled) setThumbUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [printing.image])

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${printing.rarity}の印刷違いを選ぶ`}
      className={`size-12 shrink-0 overflow-hidden rounded-md border-2 ${
        selected ? 'border-primary' : 'border-transparent'
      }`}
    >
      {thumbUrl ? (
        <img src={thumbUrl} alt={printing.rarity} className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full bg-sky-light" />
      )}
    </button>
  )
}
