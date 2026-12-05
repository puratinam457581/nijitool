// 日付まわりの共通処理

/** 実行環境のローカル日付から "YYYY.MM.DD" 形式の版番号を作る（UTC変換によるズレを避ける） */
export function localDateVersion(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}.${m}.${d}`
}
