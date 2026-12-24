// カード入力ツールから暗号化済みのデータだけをCloudflare Pagesの配信ブランチへ送る。
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { decryptText, deriveKey, fromBase64, KEY_CHECK_PLAINTEXT } from '../../../scripts/lib/crypto.ts'
import { encryptAllProducts, type EncryptAllResult } from '../../../scripts/lib/encrypt-all.ts'
import type { Manifest } from '../../../src/types/manifest.ts'
import type { Card } from '../../../src/types/card.ts'
import { PRODUCTS_ROOT, REPO_ROOT } from './store.ts'

const PRODUCTION_REF = 'refs/heads/codex/cloudflare-preview'
const MANIFEST_PATH = 'public/data/manifest.json'
const BATTLE_ENGINE_PATH = 'src/lib/battle'

function git(args: string[], env: NodeJS.ProcessEnv = process.env): string {
  try {
    return execFileSync('git', args, { cwd: REPO_ROOT, env, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch (error) {
    const detail = error instanceof Error && 'stderr' in error ? String(error.stderr).trim() : ''
    throw new Error(`git ${args[0]} に失敗しました${detail ? `。 ${detail}` : ''}`)
  }
}

async function checkCurrentPassword(password: string, manifest: Manifest): Promise<CryptoKey> {
  const key = await deriveKey(password, fromBase64(manifest.salt))
  const token = Buffer.concat([
    Buffer.from(manifest.keyCheck.iv, 'base64'),
    Buffer.from(manifest.keyCheck.ciphertext, 'base64'),
  ])
  const plaintext = await decryptText(key, token).catch(() => null)
  if (plaintext !== KEY_CHECK_PLAINTEXT) {
    throw new Error('公開中のカードデータを開くパスワードを入力してください。')
  }
  return key
}

async function battleEngineMatches(base: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  const published = git(['-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', base, '--', BATTLE_ENGINE_PATH], env)
    .split('\n').map(file => file.trim()).filter(file => file.endsWith('.ts')).sort()
  const local = await readdir(path.join(REPO_ROOT, BATTLE_ENGINE_PATH), { recursive: true }).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  const localPaths = local.filter(file => file.endsWith('.ts')).map(file => `${BATTLE_ENGINE_PATH}/${file.replaceAll('\\', '/')}`).sort()
  if (!published.length || !isDeepStrictEqual(published, localPaths)) return false
  for (const file of published) {
    const source = await readFile(path.join(REPO_ROOT, file), 'utf8')
    if (source.replaceAll('\r\n', '\n').trim() !== git(['show', `${base}:${file}`], env)) return false
  }
  return true
}

function checkBattleChanges(base: string, manifest: Manifest, key: CryptoKey, env: NodeJS.ProcessEnv) {
  return async (productId: string, cards: Card[]) => {
    const readyCards = cards.filter(card => card.battle?.status === 'ready')
    if (!readyCards.length) return
    const publishedProduct = manifest.products.find(product => product.id === productId)
    const publishedCards: Card[] = publishedProduct
      ? JSON.parse(await decryptText(key, execFileSync('git', ['show', `${base}:public/data/${publishedProduct.cardsFile}`], {
        cwd: REPO_ROOT, env, maxBuffer: 25 * 1024 * 1024,
      })))
      : []
    const publishedEffects = new Map(publishedCards.map(card => [card.id, card.battle]))
    const changed = readyCards.filter(card => !isDeepStrictEqual(card.battle, publishedEffects.get(card.id)))
    if (changed.length) {
      const ids = changed.map(card => card.id).join('、')
      throw new Error(`公開版とローカルの対戦エンジンが異なります。先に対戦エンジンをCloudflareに反映し、公開が完了してからカードデータを反映してください。変更されたカード（${ids}）`)
    }
  }
}

export interface DeployResult extends EncryptAllResult {
  committed: boolean
  pushed: boolean
}

export async function deployToProduction(password: string): Promise<DeployResult> {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  const remote = git(['ls-remote', '--exit-code', 'origin', PRODUCTION_REF], env)
  const [base, ref] = remote.split(/\s+/)
  if (ref !== PRODUCTION_REF || !/^[a-f0-9]{40}$/.test(base)) {
    throw new Error('Cloudflareの配信ブランチを確認できませんでした。')
  }
  git(['fetch', '--no-tags', 'origin', base], env)
  const currentManifest = git(['show', `${base}:${MANIFEST_PATH}`], env)
  const manifest = JSON.parse(currentManifest) as Manifest
  const key = await checkCurrentPassword(password, manifest)
  const validateCards = await battleEngineMatches(base, env) ? undefined : checkBattleChanges(base, manifest, key, env)

  // 配信ブランチを親にし、一時インデックスで暗号化データだけを差し替える。
  const temporaryDir = await mkdtemp(path.join(os.tmpdir(), 'nijitool-deploy-'))
  try {
    const workTree = path.join(temporaryDir, 'release')
    const publicDataDir = path.join(workTree, 'public', 'data')
    await mkdir(publicDataDir, { recursive: true })
    await writeFile(path.join(workTree, MANIFEST_PATH), currentManifest)
    const result = await encryptAllProducts({ password, privateDataProductsDir: PRODUCTS_ROOT, publicDataDir, validateCards })

    const releaseEnv = { ...env, GIT_INDEX_FILE: path.join(temporaryDir, 'index'), GIT_WORK_TREE: workTree }
    git(['read-tree', base], releaseEnv)
    git(['add', '-A', '--', 'public/data'], releaseEnv)
    const tree = git(['write-tree'], releaseEnv)
    if (tree === git(['rev-parse', `${base}^{tree}`], env)) {
      return { ...result, committed: false, pushed: false }
    }
    const products = result.products.map(product => `${product.id}(${product.cardCount}枚)`).join('・')
    const commit = git(['commit-tree', tree, '-p', base, '-m', `data: カードデータを本番用に反映（${products}）`], env)
    // 通常のpushなので、配信ブランチが先に更新されていたら失敗し、上書きしない。
    git(['push', 'origin', `${commit}:${PRODUCTION_REF}`], env)
    return { ...result, committed: true, pushed: true }
  } finally {
    await rm(temporaryDir, { recursive: true, force: true }).catch(() => {})
  }
}
