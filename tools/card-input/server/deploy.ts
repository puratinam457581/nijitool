// カード入力ツールの「本番に反映」画面が呼ぶ処理。private-data/products/ を暗号化して
// public/data/ に書き出し、その変更だけをコミット・pushする。
// 暗号化そのものの手順は scripts/encrypt.ts と共通（scripts/lib/encrypt-all.ts）。
//
// 【2026-12-06・ユーザーの明示的な依頼】通常なら「コミットは、こちらが頼んだときだけ行う」
// （CLAUDE.md 5章）が方針だが、ここは「反映のたびに確認は不要、自動でコミット・pushしてよい」
// という明示の了承があるため、確認なしで実行する。対象は常に public/data/ だけに限定する
// （private-data/ や他の変更には触れない）
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { encryptAllProducts, type EncryptAllResult } from '../../../scripts/lib/encrypt-all.ts'
import { PRODUCTS_ROOT, REPO_ROOT } from './store.ts'

const PUBLIC_DATA_DIR = path.join(REPO_ROOT, 'public', 'data')

function git(args: string[]): void {
  try {
    execFileSync('git', args, { cwd: REPO_ROOT, stdio: 'pipe' })
  } catch (error) {
    const stderr =
      error && typeof error === 'object' && 'stderr' in error ? String((error as { stderr: Buffer }).stderr) : ''
    throw new Error(`git ${args.join(' ')} に失敗しました: ${stderr.trim() || (error instanceof Error ? error.message : String(error))}`)
  }
}

function hasStagedChanges(): boolean {
  try {
    execFileSync('git', ['diff', '--cached', '--quiet'], { cwd: REPO_ROOT })
    return false
  } catch {
    return true
  }
}

export interface DeployResult extends EncryptAllResult {
  committed: boolean
  pushed: boolean
}

export async function deployToProduction(password: string): Promise<DeployResult> {
  const encryptResult = await encryptAllProducts({
    password,
    privateDataProductsDir: PRODUCTS_ROOT,
    publicDataDir: PUBLIC_DATA_DIR,
  })

  git(['add', 'public/data'])

  if (!hasStagedChanges()) {
    return { ...encryptResult, committed: false, pushed: false }
  }

  const productList = encryptResult.products.map((p) => `${p.id}(${p.cardCount}枚)`).join('・')
  git(['commit', '-m', `data: カードデータを本番用に反映（${productList}）`])
  git(['push'])

  return { ...encryptResult, committed: true, pushed: true }
}
