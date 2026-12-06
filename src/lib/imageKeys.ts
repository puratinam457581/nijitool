// 画像データ（db.images・暗号化ファイル内の画像一覧）で使うキーの形式。
// 副作用（DexieのDB初期化など）を持たないファイルにして、Node側のスクリプト（scripts/）からも
// そのままimportできるようにしている（src/lib/images.tsはdb.tsをimportするためNodeからは使えない）

/** 商品カバー画像（商品選択タイル用）を画像一覧の中で指す仮のキー */
export function coverImageKey(productId: string): string {
  return `cover:${productId}`
}
