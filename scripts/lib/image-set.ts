// 商品(弾)1つ分の画像一式の型。dummy生成(メモリ上のBuffer)とprivate-data読み込みの両方で使う
export interface ImageSet {
  [printingId: string]: { small: Buffer; large: Buffer }
}
