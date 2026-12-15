// public/data/manifest.json の型定義（docs/仕様_暗号化.md が正）

export interface ManifestProduct {
  /** 商品コード。例: DM01 */
  id: string
  name: string
  /** YYYY-MM-DD */
  releaseDate: string
  cardCount: number
  /** カードJSONの暗号化ファイルへの相対パス */
  cardsFile: string
  /** cardsFileの中身のsha256（hex） */
  cardsHash: string
  /** 画像の暗号化ファイルへの相対パス */
  imagesFile: string
  imageParts?: string[]
  /** imagesFileの中身のsha256（hex） */
  imagesHash: string
}

export interface Manifest {
  /** データ全体の版。更新のたびに上げる */
  version: string
  /** ISO8601文字列 */
  updatedAt: string
  /** base64。データ全体で共通のsalt */
  salt: string
  pbkdf2: {
    iterations: number
    hash: 'SHA-256'
  }
  /** 保存済みの鍵がこのデータに対して使えるかを確かめるための小さな暗号文 */
  keyCheck: {
    /** base64（12byte） */
    iv: string
    /** base64 */
    ciphertext: string
  }
  products: ManifestProduct[]
}
