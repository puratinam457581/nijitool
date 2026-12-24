import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { deriveKey, encryptKeyCheck, randomSalt } from '../../scripts/lib/crypto'
import { buildManifest } from '../../scripts/lib/manifest'

const paths = vi.hoisted(() => ({ repo: '', products: '' }))
vi.mock('../../tools/card-input/server/store.ts', () => ({
  get REPO_ROOT() { return paths.repo },
  get PRODUCTS_ROOT() { return paths.products },
}))

import { deployToProduction } from '../../tools/card-input/server/deploy'

it('対戦エンジンの整合性を確認し、Cloudflare用ブランチへ暗号化済みデータだけを送る', async () => {
  const testRoot = path.resolve('test-results')
  await mkdir(testRoot, { recursive: true })
  const directory = await mkdtemp(path.join(testRoot, 'nijitool-test-deploy-'))
  const remote = path.join(directory, 'origin.git')
  paths.repo = path.join(directory, 'repo')
  paths.products = path.join(directory, 'products')
  const branch = 'refs/heads/codex/cloudflare-preview'
  const git = (...args: string[]) => execFileSync('git', args, {
    cwd: paths.repo, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  try {
    const data = path.join(paths.repo, 'public', 'data')
    const product = path.join(paths.products, 'TEST01')
    const battleEngine = path.join(paths.repo, 'src', 'lib', 'battle')
    await mkdir(data, { recursive: true })
    await mkdir(product, { recursive: true })
    await mkdir(battleEngine, { recursive: true })
    await writeFile(path.join(battleEngine, 'effects.ts'), 'export const steps = ["draw"]\n')
    await writeFile(path.join(product, 'product.json'), JSON.stringify({ name: 'テスト商品', releaseDate: '2026-12-17' }))
    await writeFile(path.join(product, 'cards.json'), '[]')
    const password = randomUUID()
    const salt = randomSalt()
    const keyCheck = await encryptKeyCheck(await deriveKey(password, salt))
    await writeFile(path.join(data, 'manifest.json'), JSON.stringify(buildManifest({ version: 'test', salt, keyCheck, products: [] })))

    git('init', '-q', '-b', 'main')
    git('init', '-q', '--bare', remote)
    git('config', 'user.name', 'NIJITOOL Test')
    git('config', 'user.email', 'test@example.invalid')
    git('add', 'public/data', 'src/lib/battle')
    git('commit', '-qm', 'seed')
    git('remote', 'add', 'origin', remote)
    git('push', '-q', 'origin', 'HEAD:refs/heads/main', `HEAD:${branch}`)
    const before = git('rev-parse', 'HEAD')
    await writeFile(path.join(paths.repo, 'local.txt'), 'local change')
    git('add', 'local.txt')

    await expect(deployToProduction('incorrect')).rejects.toThrow('公開中のカードデータを開くパスワード')
    expect(git('ls-remote', 'origin', branch)).toBe(`${before}\t${branch}`)

    await expect(deployToProduction(password)).resolves.toMatchObject({ pushed: true })
    const deployed = git('ls-remote', 'origin', branch).split('\t')[0]
    expect(deployed).not.toBe(before)
    expect(git('diff', '--name-only', before, deployed).split('\n')).toEqual([
      'public/data/manifest.json',
      'public/data/products/TEST01-cards.enc',
      'public/data/products/TEST01-images.enc',
    ])
    expect(git('ls-remote', 'origin', 'refs/heads/main')).toBe(`${before}\trefs/heads/main`)
    expect(git('rev-parse', 'HEAD')).toBe(before)
    expect(git('diff', '--cached', '--name-only')).toBe('local.txt')

    const cardsPath = path.join(product, 'cards.json')
    const card = {
      id: 'NJ-TEST01-001', printings: [],
      battle: { version: 1, status: 'ready', effects: [{ id: 'test', steps: [{ kind: 'selectAll' }] }] },
    }
    await writeFile(cardsPath, JSON.stringify([card]))
    await writeFile(path.join(battleEngine, 'effects.ts'), 'export const steps = ["draw", "selectAll"]\r\n')
    await expect(deployToProduction(password)).rejects.toThrow(/対戦エンジンが異なります。.*NJ-TEST01-001/)
    expect(git('ls-remote', 'origin', branch)).toBe(`${deployed}\t${branch}`)

    // 配信先へエンジンを先に反映した状況を作る。
    git('fetch', '-q', 'origin', deployed)
    git('checkout', '-q', '-b', 'update-engine', deployed)
    git('add', 'src/lib/battle')
    git('commit', '-qm', 'update engine', '--only', 'src/lib/battle/effects.ts')
    git('push', '-q', 'origin', `HEAD:${branch}`)
    await expect(deployToProduction(password)).resolves.toMatchObject({ pushed: true })

    // エンジンが再び先行しても、対戦効果を触らないデータ更新は公開できる。
    await writeFile(path.join(battleEngine, 'effects.ts'), 'export const steps = ["draw", "selectAll", "declareColor"]\n')
    await writeFile(cardsPath, JSON.stringify([{ ...card, name: '名前の修正' }]))
    await expect(deployToProduction(password)).resolves.toMatchObject({ pushed: true })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 20_000)
