import { expect, test, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { deriveKey, encryptKeyCheck, randomSalt, sha256Hex } from '../../scripts/lib/crypto'
import { encryptProduct } from '../../scripts/lib/encrypt-product'
import { buildManifest } from '../../scripts/lib/manifest'
import { TEST_PASSWORD } from '../../scripts/lib/test-password'
import { encodeDeck } from '../../src/lib/deckCode'
import type { Card } from '../../src/types/card'
import type { Deck } from '../../src/types/deck'
import { dummyMatch, product } from '../fixtures/battle'

async function loadApp(page: Page, cards: Card[]) {
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  const salt = randomSalt()
  const key = await deriveKey(TEST_PASSWORD, salt)
  const image = Buffer.from('UklGRj4AAABXRUJQVlA4IDIAAADwAgCdASocACgAPm02l0ikIyIhJWgAgA2JaQAAKUNt8AD++PeAoQn3N4OMCRfhAAAAAA==', 'base64')
  const images = Object.fromEntries(cards.flatMap((card) => card.printings.map((printing) => [printing.printingId, { small: image, large: image }])))
  const { cardsEncrypted, imagesEncrypted } = await encryptProduct(key, product.id, cards, images)
  const manifest = buildManifest({
    version: 'battle-test', salt, keyCheck: await encryptKeyCheck(key),
    products: [{ ...product, cardCount: cards.length, cardsFile: 'cards.enc', cardsHash: await sha256Hex(cardsEncrypted),
      imagesFile: 'images.enc', imagesHash: await sha256Hex(imagesEncrypted) }],
  })
  await page.route('**/data/manifest.json', (route) => route.fulfill({ json: manifest }))
  await page.route('**/data/cards.enc', (route) => route.fulfill({ body: Buffer.from(cardsEncrypted) }))
  await page.route('**/data/images.enc', (route) => route.fulfill({ body: Buffer.from(imagesEncrypted) }))
  await page.goto('/')
  await page.getByPlaceholder('パスワード', { exact: true }).fill(TEST_PASSWORD)
  await page.getByRole('button', { name: '開く', exact: true }).click()
}

async function addCode(page: Page, deck: Deck) {
  await page.getByLabel('デッキコードから対戦候補に追加').fill(encodeDeck(deck))
  await page.getByRole('button', { name: '候補に追加', exact: true }).click()
}

async function startNamedMatch(page: Page, decks: [Deck, Deck]) {
  for (const [index, deck] of decks.entries()) {
    await page.getByLabel('デッキ' + (index + 1) + 'の表示名').fill(deck.name)
  }
  await page.getByRole('button', { name: '対戦を開始' }).click()
}

function choice(page: Page) { return page.getByRole('region', { name: '選択待ち' }) }

// 全画面のままでは窓の大きさを変えられない環境があるため、一度解除して変更後に戻す。
async function resizeFullscreen(page: Page, size: { width: number; height: number }) {
  const element = await page.evaluateHandle(() => document.fullscreenElement!)
  await page.evaluate(() => document.exitFullscreen())
  await page.setViewportSize(size)
  await element.evaluate(node => node.requestFullscreen())
  await element.dispose()
}

async function resolveLook(page: Page, screenshot?: string) {
  const pending = choice(page)
  const candidates = pending.locator('button[data-option-key]')
  await expect(pending).toContainText('山札の上から3枚を確認')
  await pending.getByRole('button', { name: '確認した', exact: true }).click()
  await expect(pending).toContainText('手札に加えるカード')
  await expect(candidates).toHaveCount(3)
  if (screenshot) {
    await expect(candidates.locator('img')).toHaveCount(3)
    await page.screenshot({ path: screenshot, fullPage: false })
  }
  await candidates.first().click()
  await expect(pending).toContainText('上から順に')
  const cards = pending.locator('button[aria-pressed]')
  await cards.nth(0).click()
  await pending.getByRole('button', { name: '選択をリセット' }).click()
  await expect(pending.getByRole('button', { name: '選択を確定（0 / 2）' })).toBeDisabled()
  await cards.nth(1).click()
  await pending.getByRole('button', { name: '盤面を確認' }).click()
  await expect(pending).toHaveCount(0)
  await page.getByRole('button', { name: '選択画面に戻る' }).click()
  await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await cards.nth(0).click()
  await pending.getByRole('button', { name: '選択を確定（2 / 2）' }).click()
  await pending.getByRole('button', { name: '山札の下' }).click()
}

test('カード入力で登録したダミー効果を復号した対戦で実行し、両側を操作して勝敗まで進める', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc')
  test.setTimeout(100_000)
  const { cards, decks } = dummyMatch()
  cards[1].battle = {
    version: 1, status: 'ready',
    effects: [{ id: 'boost', label: 'ライバーのパワーを上げる', timing: 'main', once: true,
      steps: [
        { kind: 'pick', key: '強化するライバー', chooser: 'own', count: 1, query: { side: 'own', zones: ['field'], type: 'liver' } },
        { kind: 'power', from: '強化するライバー', amount: 5000 },
      ],
    }],
  }
  const fixtureRoot = path.resolve('test-results', 'battle-input', 'products', product.id)
  await mkdir(fixtureRoot, { recursive: true })
  await writeFile(path.join(fixtureRoot, 'product.json'), JSON.stringify(product))
  await writeFile(path.join(fixtureRoot, 'cards.json'), JSON.stringify(cards))
  await page.goto('http://localhost:' + (process.env.NIJITOOL_TEST_INPUT_PORT ?? '5184') + '/')
  const inputProduct = page.getByRole('button', { name: /一人回し確認用ダミー（DM91）/ })
  await expect(inputProduct).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('row')).toHaveCount(0)
  await page.getByRole('button', { name: '絞り込み', exact: true }).click()
  const filterDialog = page.getByRole('dialog', { name: '絞り込み' })
  await filterDialog.getByRole('button', { name: 'チャンネル', exact: true }).click()
  await filterDialog.getByRole('button', { name: '2件を表示' }).click()
  await expect(page.getByRole('row')).toHaveCount(2)
  await page.getByRole('textbox', { name: 'カードを検索' }).fill(cards[0].id)
  await expect(page.getByRole('row')).toHaveCount(1)
  await page.getByRole('row').filter({ hasText: cards[0].id }).click()
  const editor = page.getByRole('region', { name: '対戦用の効果' })
  await editor.getByRole('button', { name: /ひな形を追加/ }).click()
  await editor.getByLabel('発動タイミング').selectOption('main')
  await editor.getByLabel('ターン1回', { exact: true }).check()
  await editor.getByRole('button', { name: '効果を複製' }).click()
  await expect(editor.getByLabel('効果の名前').nth(1)).toHaveValue('山札の上3枚から1枚を手札への複製')
  await editor.getByRole('button', { name: '効果を削除' }).nth(1).click()
  const firstStep = editor.getByRole('group', { name: '1. 山札の上を見る' })
  await firstStep.getByLabel('枚数').fill('4')
  await expect(editor.getByText(/山札の上を見る（.*4枚/)).toBeVisible()
  await firstStep.getByLabel('枚数').fill('3')
  await editor.getByLabel('対戦用の登録状態').selectOption('ready')
  await expect(editor).toContainText('保存前の確認')
  await editor.getByRole('button', { name: '練習盤面で試す' }).click()
  await expect(page.getByRole('dialog', { name: '効果の練習盤面' })).toBeVisible()
  await resolveLook(page)
  await page.getByRole('button', { name: '練習盤面を閉じる' }).click()
  await page.screenshot({ path: testInfo.outputPath('effect-editor.png'), fullPage: true })
  const saved = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/cards/' + cards[0].id))
  await page.getByRole('button', { name: '保存', exact: true }).click()
  expect((await saved).ok()).toBe(true)
  const stored = JSON.parse(await readFile(path.join(fixtureRoot, 'cards.json'), 'utf8')) as Card[]
  expect(stored[0].battle?.effects[0].timing).toBe('main')
  await page.route('**/raw-image/**', (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="838"><rect width="600" height="838" rx="20" fill="#dcebf5"/><text x="300" y="420" text-anchor="middle" font-size="64">DUMMY</text></svg>',
  }))
  await page.getByRole('button', { name: /一覧に戻る/ }).click()
  await page.getByRole('button', { name: '一人回しを試す' }).click()
  await expect(page.locator('[data-battle-design="main"]')).toHaveCount(0)
  await addCode(page, decks[0])
  await addCode(page, decks[1])
  await page.getByRole('radio', { name: 'デッキ1' }).check()
  await startNamedMatch(page, decks)
  for (const deck of decks) {
    await expect(choice(page)).toContainText(deck.name)
    await choice(page).getByRole('button', { name: 'この手札で進める' }).click()
  }
  await page.getByRole('region', { name: '手前 ' + decks[0].name })
    .getByRole('button', { name: '練習チャンネル1', exact: true }).click()
  await page.getByRole('button', { name: '山札の上3枚から1枚を手札へ' }).click()
  const seen = choice(page).locator('[aria-label="確認できるカード"] img')
  await expect(seen).toHaveCount(3)
  await expect.poll(() => seen.evaluateAll((images) => images.map((img) => (img as HTMLImageElement).naturalHeight)))
    .toEqual([838, 838, 838])
  const bounds = await seen.evaluateAll((images) => images.map((img) => {
    const { x, y, height } = img.getBoundingClientRect()
    return { x, y, height }
  }))
  expect(bounds.map(({ y }) => y)).toEqual(Array(3).fill(bounds[0].y))
  expect(bounds[2].x).toBeGreaterThan(bounds[0].x)
  expect(Math.max(...bounds.map(({ height }) => height))).toBeLessThanOrEqual(160)
  await expect(choice(page).getByRole('button', { name: '確認した', exact: true })).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: testInfo.outputPath('input-deck-look.png') })
  await resolveLook(page)
  await loadApp(page, stored)
  await page.getByRole('button', { name: 'メニュー', exact: true }).click()
  await page.getByRole('button', { name: 'BATTLE', exact: true }).click()
  await expect(page.getByRole('heading', { name: '一人回し', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('battle-setup-empty.png') })
  const invalid = { ...decks[0], name: '構築違反デッキ', cards: decks[0].cards.slice(1) }
  await addCode(page, invalid)
  await expect(page.getByRole('option', { name: invalid.name })).toHaveCount(0)
  await page.getByText(invalid.name, { exact: true }).click()
  await expect(page.getByText('あと4枚足りません')).toBeVisible()
  await addCode(page, decks[0])
  await addCode(page, decks[1])
  await page.getByRole('radio', { name: 'デッキ2' }).check()
  await expect(page.locator('.battle-channel-preview img')).toHaveCount(2)
  await page.screenshot({ path: testInfo.outputPath('battle-setup-ready.png') })
  await page.setViewportSize({ width: 1366, height: 768 })
  await expect(page.getByRole('button', { name: '対戦を開始' })).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await startNamedMatch(page, decks)
  await expect(page.getByRole('button', { name: '全画面を解除' })).toBeVisible()
  expect(await page.evaluate(() => !!document.fullscreenElement?.querySelector('main'))).toBe(true)
  await resizeFullscreen(page, { width: 1800, height: 1260 })
  const playArea = page.getByRole('main', { name: '対戦盤面' })
  const playFields = playArea.getByRole('region', { name: /^フィールド/ })
  const firstFieldHeight = (await playFields.first().boundingBox())!.height
  await resizeFullscreen(page, { width: 1800, height: 1440 })
  await expect.poll(async () => (await playFields.first().boundingBox())!.height).toBeGreaterThan(firstFieldHeight + 35)
  const fullBoard = (await playArea.boundingBox())!
  const bgmButton = page.getByRole('button', { name: 'BGM', exact: true })
  const bgmBounds = (await bgmButton.boundingBox())!
  expect(bgmBounds.y + bgmBounds.height).toBeGreaterThan(1400)
  expect(fullBoard.y + fullBoard.height).toBeGreaterThan(bgmBounds.y - 16)
  await expect(playFields.first().locator('[data-empty-field-slot]')).toHaveCount(5)
  // 盤面の行の変更後、ResizeObserver がカード枠の高さを更新する。
  await expect.poll(async () => (await playFields.first().locator('[data-empty-field-slot]').first().boundingBox())!.height).toBeGreaterThan(165)
  await choice(page).getByRole('button', { name: '盤面を確認' }).click()
  await page.screenshot({ path: testInfo.outputPath('battle-fullscreen.png') })
  await page.getByRole('button', { name: '選択画面に戻る' }).click()
  await resizeFullscreen(page, { width: 1440, height: 900 })
  await page.locator('input[aria-label="BGMファイル"]').setInputFiles([
    { name: '01-opening.wav', mimeType: 'audio/wav', buffer: testWave() },
    { name: '02-late.wav', mimeType: 'audio/wav', buffer: testWave() },
  ])
  await bgmButton.click()
  const bgm = page.getByRole('dialog', { name: '対戦のBGM' })
  await bgm.getByRole('combobox', { name: '終盤の曲（任意）', exact: true }).selectOption({ label: '02-late.wav' })
  await bgm.getByRole('button', { name: '再生', exact: true }).click()
  await expect(bgm.getByRole('button', { name: '一時停止' })).toBeVisible()
  await bgm.getByRole('button', { name: '閉じる' }).click()
  const battleAudio = page.locator('audio')
  await expect(battleAudio).toHaveAttribute('data-bgm-track', 'opening')
  const openingSrc = await battleAudio.evaluate(player => player.currentSrc)
  const visibleHands = playArea.getByRole('region', { name: /^手札/ })
  const cropped = visibleHands.last().locator('[data-cropped-hand]')
  await expect(cropped).toHaveCount(1)
  expect(await cropped.evaluate((strip) => strip.scrollHeight > strip.clientHeight)).toBe(true)
  await expect(visibleHands.first().locator('[data-cropped-hand]')).toHaveCount(0)
  await expect(choice(page)).toContainText(decks[1].name)
  await expect(page.getByRole('region', { name: '手前 ' + decks[1].name })).toBeVisible()
  await expect(page.getByRole('main', { name: '対戦盤面' }).getByRole('region', { name: '選択待ち' })).toContainText('先攻の手札 5枚')
  await choice(page).getByRole('button', { name: 'すべて引き直す' }).click()
  await expect(choice(page)).toContainText(decks[0].name)
  await expect(visibleHands.locator('[data-cropped-hand]')).toHaveCount(0)
  const secondHandCard = (await visibleHands.last().getByRole('button').last().boundingBox())!
  expect(secondHandCard.y + secondHandCard.height).toBeLessThan(900)
  await choice(page).getByRole('button', { name: 'この手札で進める' }).click()

  const hand = (name: string) => page.getByRole('region', { name: '手前 ' + name }).getByRole('region', { name: /^手札/ })
  const field = (name: string) => page.getByRole('region', { name: '手前 ' + name }).getByRole('region', { name: /^フィールド/ })
  const end = page.getByTestId('battle-next-phase')
  const source = hand(decks[1].name).getByRole('button').first()
  await source.hover()
  const hover = page.getByRole('tooltip', { name: 'カードの拡大表示' })
  await expect(hover.locator('img')).toBeVisible()
  await expect(source).toHaveText('')
  await expect(hover).toHaveText('')
  expect((await hover.boundingBox())!.width).toBeGreaterThan(300)
  const preparationLog = page.getByRole('region', { name: '対戦ログ' })
  await expect(preparationLog.getByText(/初手5枚を引き直した/)).toHaveCount(1)
  await expect(preparationLog.getByText('カード1枚を山札から手札へ', { exact: true })).toHaveCount(0)
  const transfer = await page.evaluateHandle(() => new DataTransfer())
  await source.dispatchEvent('dragstart', { dataTransfer: transfer })
  await expect(field(decks[1].name)).toHaveAttribute('data-drop-ready', 'true')
  const near = page.getByRole('region', { name: '手前 ' + decks[1].name })
  await expect(near.getByRole('region', { name: 'ステージ', exact: true })).not.toHaveAttribute('data-drop-ready', 'true')
  await source.dispatchEvent('dragend', { dataTransfer: transfer })
  await source.dragTo(field(decks[1].name))
  const boostedCard = field(decks[1].name).getByRole('button').first()
  const boostedPower = boostedCard.locator('[data-field-power]')
  const basePower = Number((await boostedPower.innerText()).replaceAll(',', ''))
  expect(basePower).toBeGreaterThan(0)
  await near.getByRole('button', { name: '練習チャンネル2', exact: true }).click()
  await page.getByRole('button', { name: 'ライバーのパワーを上げる' }).click()
  const boostOption = choice(page).locator('button[data-option-key]').first()
  await expect(boostOption).toContainText('自分の場 1番')
  await expect(boostOption.locator('img')).toBeVisible()
  await boostOption.focus()
  await expect(field(decks[1].name).locator('[data-field-slot="1"]')).toHaveAttribute('data-target-highlight', 'true')
  await boostedCard.click()
  await expect(boostedPower).toHaveText((basePower + 5000).toLocaleString('ja-JP'))
  await expect(boostedCard).toHaveAttribute('aria-description', new RegExp('パワー ' + (basePower + 5000)))
  await page.getByRole('button', { name: '一手戻る' }).click()
  await expect(boostedPower).toHaveText(basePower.toLocaleString('ja-JP'))
  await boostedCard.click()
  await expect(boostedPower).toHaveText((basePower + 5000).toLocaleString('ja-JP'))
  await page.mouse.move(0, 0)
  await page.screenshot({ path: testInfo.outputPath('battle-field-power.png') })
  await expect(end).toHaveText('セットフェイズへ')
  await end.click()
  await expect(page.getByRole('main', { name: '対戦盤面' }).getByRole('heading', { name: 'セットフェイズ' })).toBeVisible()
  await hand(decks[1].name).getByRole('button').first().dragTo(near.getByRole('region', { name: 'セット（裏向き）' }))
  await expect(near.getByRole('region', { name: 'セット（裏向き）' }).getByRole('button')).toHaveCount(1)
  await end.click()
  const deckA = page.getByRole('region', { name: '手前 ' + decks[0].name })
  const opponent = () => page.getByRole('region', { name: /^奥 / })
  const opponentField = opponent().getByRole('region', { name: /^フィールド/ })
  const opponentCard = opponentField.getByRole('button').first()
  const opponentArt = opponentCard.locator('img')
  await expect(opponentArt).toHaveCSS('transform', 'none')
  await expect(opponentCard.locator('[data-field-power]')).toHaveText(basePower.toLocaleString('ja-JP'))
  const opponentLine = opponent().getByRole('region', { name: 'カラーライン' })
  const lineCards = opponentLine.getByRole('button')
  await expect(lineCards).toHaveCount(7)
  await lineCards.first().hover()
  await expect(page.getByRole('tooltip', { name: 'カードの拡大表示' })).toHaveCount(0)
  const firstSlot = (await lineCards.first().boundingBox())!
  const lastSlot = (await lineCards.last().boundingBox())!
  const opponentDeck = (await opponent().getByRole('region', { name: '山札', exact: true }).boundingBox())!
  expect(firstSlot.x).toBe(lastSlot.x)
  expect(firstSlot.height).toBeGreaterThan(24)
  expect(lastSlot.y + lastSlot.height).toBeLessThan(opponentDeck.y)
  expect(lastSlot.y).toBeGreaterThan(firstSlot.y)
  const farChannel = (await opponent().getByRole('region', { name: 'チャンネル', exact: true }).boundingBox())!
  const nearChannel = (await deckA.getByRole('region', { name: 'チャンネル', exact: true }).boundingBox())!
  expect(Math.abs((farChannel.x + farChannel.width / 2) - (nearChannel.x + nearChannel.width / 2))).toBeLessThan(1)
  for (let column = 1; column <= 5; column++) {
    const farSlot = (await playFields.first().locator('[data-field-slot="' + column + '"]').boundingBox())!
    const nearSlot = (await playFields.last().locator('[data-field-slot="' + column + '"]').boundingBox())!
    expect(Math.abs(farSlot.x - nearSlot.x)).toBeLessThan(1)
    expect(Math.abs(farSlot.width - nearSlot.width)).toBeLessThan(1)
    if (column === 3) expect(Math.abs((farSlot.x + farSlot.width / 2) - (farChannel.x + farChannel.width / 2))).toBeLessThan(1)
  }
  const farStage = (await opponent().getByRole('region', { name: 'ステージ', exact: true }).boundingBox())!
  const nearSet = (await deckA.getByRole('region', { name: 'セット（裏向き）', exact: true }).boundingBox())!
  expect(Math.abs(farStage.x - nearSet.x)).toBeLessThan(1)
  expect(Math.abs(farStage.width - nearSet.width)).toBeLessThan(1)
  expect(nearSet.width).toBeLessThan(110)
  const farPile = (await opponent().getByRole('region', { name: 'ログ', exact: true }).boundingBox())!
  const nearPile = (await deckA.getByRole('region', { name: 'ログ', exact: true }).boundingBox())!
  expect(farPile.x).toBeLessThan(farChannel.x)
  expect(nearPile.x).toBeGreaterThan(nearChannel.x)
  await expect(playFields.last().locator('[data-empty-field-slot]')).toHaveCount(5)
  await expect(playFields.first().locator('[data-empty-field-slot]')).toHaveCount(4)
  const rainbow = () => opponent().getByRole('region', { name: /^にじエリア/ })
  const rainbowSlots = rainbow().getByRole('listitem')
  await expect(rainbowSlots).toHaveCount(7)
  const firstRainbow = (await rainbowSlots.first().boundingBox())!
  const lastRainbow = (await rainbowSlots.last().boundingBox())!
  expect(firstRainbow.y).toBe(lastRainbow.y)
  expect(lastRainbow.x).toBeGreaterThan(firstRainbow.x)
  await deckA.getByRole('button', { name: '練習チャンネル1', exact: true }).click()
  await page.getByRole('button', { name: '山札の上3枚から1枚を手札へ' }).click()
  await expect(end).toBeDisabled()
  const log = page.getByRole('region', { name: '対戦ログ' })
  await expect(log.getByRole('heading', { name: /練習チャンネル1 · 山札の上3枚/ })).toBeVisible()
  await expect(page.getByRole('complementary', { name: '進行案内' })).toContainText('練習チャンネル1')
  await resolveLook(page, testInfo.outputPath('battle-effect.png'))
  await expect(hand(decks[0].name)).toHaveAttribute('aria-label', '手札 8枚')
  for (let index = 0; index < 5; index++) {
    await hand(decks[0].name).getByRole('button').first().click()
    await page.getByRole('button', { name: '登場させる' }).click()
  }
  const fullField = field(decks[0].name)
  await expect(fullField.locator('[data-field-power]')).toHaveCount(5)
  const fieldCards = await fullField.getByRole('button').evaluateAll((buttons) => buttons.map((button) => {
    const card = button.getBoundingClientRect()
    const power = button.querySelector('[data-field-power]')!.getBoundingClientRect()
    return { left: card.left, right: card.right, top: card.top, bottom: card.bottom, powerLeft: power.left, powerBottom: power.bottom }
  }))
  for (const [index, card] of fieldCards.entries()) {
    expect(card.powerLeft - card.left).toBeLessThan(5)
    expect(card.bottom - card.powerBottom).toBeLessThan(5)
    if (index > 0) {
      expect(card.left).toBeGreaterThan(fieldCards[index - 1].right)
      expect(card.left - fieldCards[index - 1].right).toBeLessThan(12)
      expect(card.top).toBe(fieldCards[0].top)
    }
  }
  await end.click()
  const caller = field(decks[0].name).getByRole('button').first()
  const ready = (await caller.boundingBox())!
  await caller.dragTo(opponentLine)
  await expect(caller).toHaveAttribute('data-facing', 'rested')
  await expect(caller.locator('img')).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)')
  await expect(caller.locator('[data-field-power]')).toBeVisible()
  const rested = (await caller.boundingBox())!
  const upright = (await fullField.getByRole('button').nth(1).boundingBox())!
  expect(Math.abs(rested.width - ready.height)).toBeLessThan(1)
  expect(Math.abs(rested.height - ready.width)).toBeLessThan(1)
  expect(Math.abs(upright.height - ready.height)).toBeLessThan(1)
  expect(rested.x + rested.width).toBeLessThan(upright.x)
  const oppositeSlot = (await opponentField.locator('[data-field-slot="1"]').boundingBox())!
  expect(Math.abs(oppositeSlot.x + oppositeSlot.width / 2 - (rested.x + rested.width / 2))).toBeLessThan(1)
  await expect(choice(page).getByRole('button', { name: '1番 · 裏向きのカラー' })).toBeVisible()
  await lineCards.first().click()
  await expect(page.getByText('カラーコール成功', { exact: true })).toBeVisible()
  await expect(rainbow()).toHaveAttribute('aria-label', 'にじエリア 1 / 7')
  const collected = rainbow().getByRole('listitem', { name: / 獲得済み$/ })
  await expect(collected).toHaveCount(1)
  await expect(collected).toHaveClass(/bg-nj-[roygbiv]/)
  await expect(collected.getByRole('button')).toHaveCount(0)
  await expect(opponentLine.getByText('1 空き', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '一手戻る' }).click()
  await expect(page.getByText('カラーコール成功', { exact: true })).toHaveCount(0)
  await expect(rainbow()).toHaveAttribute('aria-label', 'にじエリア 0 / 7')
  await expect(choice(page).getByRole('button', { name: '1番 · 裏向きのカラー' })).toBeVisible()
  await page.getByRole('button', { name: '全画面を解除' }).click()
  await expect(page.getByRole('button', { name: '全画面表示', exact: true })).toBeVisible()
  await expect(choice(page)).toContainText('カラーラインから1枚')
  await page.setViewportSize({ width: 2200, height: 1200 })
  const board = (await page.getByRole('main', { name: '対戦盤面' }).boundingBox())!
  expect(board.width).toBeGreaterThan(1500)
  await page.getByRole('main', { name: '対戦盤面' }).evaluate((element) => element.closest('.overflow-auto')?.scrollTo(0, 0))
  await page.screenshot({ path: testInfo.outputPath('battle-pc.png'), fullPage: true })
  await choice(page).getByRole('button').first().click()
  await end.click()
  await end.click()
  const restedOnFarSide = opponentField.getByRole('button').first()
  await expect(restedOnFarSide).toHaveAttribute('data-facing', 'rested')
  await expect(restedOnFarSide.locator('img')).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)')

  const bgmThresholds = new Set<number>()
  for (let round = 0; round < 13; round++) {
    const name = decks[round % 2 === 0 ? 1 : 0].name
    await end.click()
    await field(name).getByRole('button').first().click()
    await page.getByRole('button', { name: 'カラーコールする' }).click()
    await choice(page).getByRole('button').first().click()
    const collected = await page.locator('[data-battle-zone="rainbow"]').evaluateAll(zones =>
      Math.max(...zones.map(zone => Number(zone.getAttribute('aria-label')?.match(/にじエリア (\d+)/)?.[1] ?? 0))))
    if (collected === 4 || collected === 5) {
      bgmThresholds.add(collected)
      await expect(battleAudio).toHaveAttribute('data-bgm-track', collected === 5 ? 'late' : 'opening')
    }
    if (await page.getByRole('status').filter({ hasText: 'の勝利' }).count()) break
    await end.click()
    await end.click()
  }
  await expect(page.getByRole('status').filter({ hasText: 'の勝利' })).toHaveText(/^(先攻|後攻) · 練習デッキ[AB]の勝利$/)
  await expect(battleAudio).toHaveAttribute('data-bgm-track', 'late')
  expect([...bgmThresholds]).toEqual([4, 5])
  await expect.poll(() => battleAudio.evaluate((player, original) => !player.paused && player.currentSrc !== original, openingSrc)).toBe(true)
  await expect(log.getByText(/のにじエリアが7枚/)).toBeVisible()
  await page.getByRole('button', { name: '一手戻る' }).click()
  await expect(choice(page)).toContainText('カラーラインから1枚')
  await page.getByRole('button', { name: '全画面表示', exact: true }).click()
  await expect(page.getByRole('button', { name: '全画面を解除' })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '準備に戻る' }).click()
  await expect(page.getByRole('heading', { name: '対戦準備' })).toBeVisible()
  await expect(battleAudio).toHaveAttribute('data-bgm-track', 'opening')
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
})

test('ステージへのドラッグは合法な置き場所を示しコスト選択を通る', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc')
  await page.addInitScript(() => {
    HTMLElement.prototype.requestFullscreen = () => Promise.reject(new DOMException('全画面表示を許可しない', 'NotAllowedError'))
  })
  const { cards, decks } = dummyMatch()
  cards[0].battle = {
    version: 1, status: 'ready',
    effects: [{
      id: 'under-test', label: 'チャンネルの下に置く', timing: 'main',
      steps: [
        { kind: 'pick', key: '手札を選ぶ', chooser: 'own', query: { side: 'own', zones: ['hand'] }, count: 1 },
        { kind: 'move', from: '手札を選ぶ', to: 'under' },
      ],
    }],
  }
  const staging = cards.map((card): Card => {
    if (card.type !== 'liver') return card
    return { ...card, type: 'stage', name: '練習ステージ ' + card.id.slice(-3), level: 1, power: undefined }
  })
  await loadApp(page, staging)
  await page.getByRole('button', { name: 'メニュー', exact: true }).click()
  await page.getByRole('button', { name: 'BATTLE', exact: true }).click()
  await addCode(page, decks[0])
  await addCode(page, decks[1])
  await expect(page.getByLabel('デッキ1の表示名')).toHaveAttribute('placeholder', '練習チャンネル1')
  await startNamedMatch(page, decks)
  await expect(choice(page)).toContainText('初手を引き直しますか')
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  for (let side = 0; side < 2; side++) await choice(page).getByRole('button', { name: 'この手札で進める' }).click()
  const near = page.getByRole('region', { name: '手前 ' + decks[0].name })
  const hand = near.getByRole('region', { name: /^手札/ })
  const card = hand.getByRole('button').first()
  const stage = near.getByRole('region', { name: 'ステージ', exact: true })
  const transfer = await page.evaluateHandle(() => new DataTransfer())
  await card.dispatchEvent('dragstart', { dataTransfer: transfer })
  await expect(stage).toHaveAttribute('data-drop-ready', 'true')
  await expect(near.getByRole('region', { name: /^フィールド/ })).not.toHaveAttribute('data-drop-ready', 'true')
  await card.dispatchEvent('dragend', { dataTransfer: transfer })
  await card.dragTo(stage)
  await expect(choice(page)).toContainText('コストとしてログに置くカードを1枚')
  await expect(stage.getByRole('button')).toHaveCount(0)
  const cost = choice(page).getByRole('button').first()
  await expect(cost).toContainText(/手札 · NJ-DM91-/)
  await expect(cost.locator('img')).toBeVisible()
  await cost.click()
  await expect(stage.getByRole('button')).toHaveCount(1)
  const log = page.getByRole('region', { name: '対戦ログ' })
  await expect(log.getByRole('listitem').filter({ hasText: /^コスト — 練習ステージ/ }).locator('img')).toBeVisible()
  const usedImage = log.getByRole('listitem').filter({ hasText: /の使用を宣言/ }).locator('img')
  await expect(usedImage).toBeVisible()
  expect((await usedImage.boundingBox())!.width).toBeLessThan(40)
  await log.getByRole('button', { name: /を拡大$/ }).first().click()
  await expect(page.getByRole('tooltip', { name: 'カードの拡大表示' }).locator('img')).toBeVisible()
  const channel = near.getByRole('region', { name: 'チャンネル', exact: true })
  await expect(channel.getByRole('region', { name: 'チャンネルの下' })).toHaveCount(0)
  await channel.getByRole('button').click()
  await page.getByRole('button', { name: 'チャンネルの下に置く', exact: true }).click()
  await choice(page).getByRole('button').first().click()
  const under = channel.getByRole('region', { name: 'チャンネルの下' })
  await under.getByText('下に1枚', { exact: true }).click()
  await expect(under.getByRole('button', { name: /^練習ステージ/ })).toBeVisible()
})

test('ログにある同名カードを画像で見分けて登場させ、表向きのカラーを実際の色で表示する', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc')
  const { cards, decks } = dummyMatch()
  for (const card of cards.filter((card) => card.type === 'liver')) {
    card.name = '同名の練習ライバー'
    card.power = 8000
  }
  cards[0].battle = {
    version: 1, status: 'ready',
    effects: [{ id: 'revive', label: 'ログからライバーを登場させる', timing: 'main',
      steps: [
        { kind: 'pick', key: 'ログに置く手札', chooser: 'own', count: 2, exact: true, query: { side: 'own', zones: ['hand'] } },
        { kind: 'move', from: 'ログに置く手札', to: 'log' },
        { kind: 'pick', key: 'ログから登場させるライバー', chooser: 'own', count: 1, optional: true,
          query: { side: 'own', zones: ['log'], type: 'liver', maxLevel: 3, tag: '練習' } },
        { kind: 'move', from: 'ログから登場させるライバー', to: 'field', facing: 'rested' },
        { kind: 'pick', key: '表にするカラー', chooser: 'own', count: 1, query: { side: 'other', zones: ['line'], face: 'down' } },
        { kind: 'face', from: '表にするカラー' },
      ],
    }],
  }
  await loadApp(page, cards)
  await page.getByRole('button', { name: 'メニュー', exact: true }).click()
  await page.getByRole('button', { name: 'BATTLE', exact: true }).click()
  await addCode(page, decks[0])
  await addCode(page, decks[1])
  await startNamedMatch(page, decks)
  for (const deck of decks) {
    await expect(choice(page)).toContainText(deck.name)
    await choice(page).getByRole('button', { name: 'この手札で進める' }).click()
  }
  const near = page.getByRole('region', { name: '手前 ' + decks[0].name })
  const hand = near.getByRole('region', { name: /^手札/ })
  await expect(hand.locator('img')).toHaveCount(5)
  const imageUrls = await hand.locator('img').evaluateAll((images) => images.map((img) => (img as HTMLImageElement).src))
  const different = imageUrls.findIndex((url) => url !== imageUrls[0])
  expect(different).toBeGreaterThan(0)
  await near.getByRole('button', { name: '練習チャンネル1' }).click()
  await page.getByRole('button', { name: 'ログからライバーを登場させる' }).click()
  await hand.getByRole('button').first().click()
  await hand.getByRole('button').nth(different).click()
  await choice(page).getByRole('button', { name: '選択を確定（2 / 2）' }).click()
  const central = page.getByRole('main', { name: '対戦盤面' }).getByRole('region', { name: '選択待ち' })
  await expect(central).toContainText('ログから登場させるライバー')
  const candidates = central.getByRole('button', { name: '同名の練習ライバー' })
  await expect(candidates).toHaveCount(2)
  await expect(candidates.locator('img')).toHaveCount(2)
  await expect(candidates.first()).toHaveAttribute('aria-description', /Lv0 · 8000、NJ-DM91-/)
  await expect(candidates.last()).toHaveAttribute('aria-description', /Lv0 · 8000、NJ-DM91-/)
  expect(await candidates.first().innerText()).not.toBe(await candidates.last().innerText())
  const selectedImage = await candidates.last().locator('img').getAttribute('src')
  await page.screenshot({ path: testInfo.outputPath('battle-log-choice.png') })
  await central.getByRole('button', { name: '盤面を確認' }).click()
  const openLog = near.getByRole('region', { name: 'ログ', exact: true }).getByRole('button', { name: 'ログを開く（2枚）' })
  await openLog.click()
  const pile = page.getByRole('dialog', { name: /のログ 2枚/ })
  const pileCards = pile.getByRole('list', { name: 'ログのカード' }).getByRole('button')
  await expect(pileCards.locator('img')).toHaveCount(2)
  expect((await pileCards.first().locator('img').boundingBox())!.width).toBeGreaterThan(100)
  await expect(pileCards.first()).toHaveText('')
  await pileCards.nth(1).hover()
  const pilePreview = pile.getByRole('tooltip', { name: 'カードの拡大表示' })
  await expect(pilePreview.locator('img')).toBeVisible()
  expect((await pilePreview.boundingBox())!.width).toBeGreaterThan(300)
  await page.screenshot({ path: testInfo.outputPath('battle-log-pile.png') })
  await page.keyboard.press('Escape')
  await expect(pile).toHaveCount(0)
  await expect(openLog).toBeFocused()
  await page.getByRole('button', { name: '選択画面に戻る' }).click()
  await candidates.last().click()
  const selected = near.getByRole('region', { name: /^フィールド/ }).getByRole('button')
  await expect(selected).toHaveAttribute('data-facing', 'rested')
  await expect(selected.locator('img')).toHaveAttribute('src', selectedImage!)
  const opponentLine = page.getByRole('region', { name: /^奥 / }).getByRole('region', { name: 'カラーライン' })
  const firstColor = opponentLine.getByRole('button').first()
  await expect(firstColor).toHaveAccessibleName('1番 裏向きのカラー')
  await expect(firstColor).not.toHaveClass(/bg-nj-[roygbiv]/)
  await firstColor.click()
  await expect(firstColor).toHaveAccessibleName(/^1番 [赤橙黄緑青藍紫]$/)
  await expect(firstColor).toHaveClass(/bg-nj-[roygbiv]/)
  await expect(firstColor).toHaveText(/^[ROYGBIV]$/)
  const letter = (await firstColor.innerText()).trim()
  await expect(opponentLine.getByRole('button').nth(1)).not.toHaveClass(/bg-nj-[roygbiv]/)
  await page.screenshot({ path: testInfo.outputPath('battle-revealed-color.png') })
  const nextPhase = page.getByTestId('battle-next-phase')
  for (let phase = 0; phase < 6; phase++) await nextPhase.click()
  await selected.click()
  await page.getByRole('button', { name: 'カラーコールする' }).click()
  await expect(firstColor).toHaveText(letter)
  await expect(choice(page)).toContainText('対応色 R · O · Y · G · B · I · V')
  await expect(choice(page).getByRole('button', { name: '1番 · ' + letter + 'のカラー', exact: true })).toHaveAttribute('aria-description', '対応色')
  await choice(page).getByRole('button', { name: '1番 · ' + letter + 'のカラー', exact: true }).click()
  await expect(opponentLine.getByText('1 空き', { exact: true })).toBeVisible()
  await expect(page.getByText('カラーコール成功', { exact: true })).toBeVisible()
})

test('ログが60枚あっても見出しを残して最後までスクロールできる', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc')
  await page.setViewportSize({ width: 1280, height: 768 })
  await page.goto('/tests/fixtures/battle-log-pile.html')
  const pile = page.getByRole('dialog', { name: '練習デッキのログ 60枚' })
  const cards = pile.getByRole('list', { name: 'ログのカード' }).getByRole('button')
  await expect(cards.locator('img')).toHaveCount(60)
  await expect(cards.last()).not.toBeInViewport()
  await cards.last().scrollIntoViewIfNeeded()
  await expect(cards.last()).toBeInViewport({ ratio: 1 })
  await expect(pile.getByRole('heading')).toBeInViewport({ ratio: 1 })
  await expect(pile.getByRole('button', { name: '閉じる' })).toBeInViewport({ ratio: 1 })
  const overflow = await pile.evaluate((element) => Array.from(element.querySelectorAll('div, ul')).some((child) => child.scrollWidth > child.clientWidth + 1))
  expect(overflow).toBe(false)
  await cards.last().focus()
  await expect(pile.getByRole('tooltip').locator('img')).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('battle-log-60.png') })
})

test('動きを減らす設定でもカードを追加でき、枚数が反映される', async ({ page }, info) => {
  if (info.project.name === 'pc') await page.setViewportSize({ width: 1920, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await loadApp(page, dummyMatch().cards)
  await expect(page.locator('.phone-demo')).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', { name: '新しいデッキ' }).click()
  const channel = page.getByRole('button', { name: '練習チャンネル1を選ぶ' })
  await expect(channel).toBeVisible()
  const { width } = (await channel.boundingBox())!
  expect(width).toBeLessThanOrEqual(316)
  if (info.project.name === 'mobile') expect(width).toBeLessThan(195)
  await channel.click()
  await page.getByRole('button', { name: /右クリックで1枚追加/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '1枚増やす' }).click()
  await expect(page.locator('.deck-number')).toHaveText('1')
  await dialog.getByRole('button', { name: '1枚減らす' }).click()
  await expect(page.locator('.deck-number')).toHaveText('0')
})

test('主要画面を巡回しデッキを作成してホームから再開する', async ({ page }, info) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  const go = async (tab: string) => {
    await button('メニュー').click()
    await button(tab).click()
  }
  const capture = async (name: string) => {
    if (process.env.NIJI_REVIEW) {
      await page.waitForTimeout(450)
      await page.screenshot({ path: 'test-results/' + info.project.name + '-' + name + '.png' })
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await loadApp(page, dummyMatch().cards)
  await expect(button('メニュー')).toBeVisible()
  await capture('home')
  await expect(page.locator('.demo-grid .sample-card')).toHaveCount(50)
  await page.getByRole('button', { name: /所持枚数の管理/ }).click()
  await expect(page.getByRole('button', { name: /すべてのカードを見る/ })).toBeVisible()
  await go('HOME')
  await page.getByRole('button', { name: /デッキ制作.*デッキ一覧へ/ }).click()
  await expect(page.getByRole('heading', { name: 'デッキ一覧' })).toBeVisible()
  await go('HOME')
  await button('ガイドを読む').click()
  await expect(page.getByRole('heading', { name: '使い方', exact: true })).toBeVisible()
  for (const tab of ['GUIDE', 'SETTINGS', 'MEMO', 'CARDS']) {
    await go(tab)
    await capture(tab)
  }
  await page.getByRole('button', { name: /すべてのカードを見る/ }).click()
  await page.getByPlaceholder('名前・効果・タグで検索').fill('練習')
  await capture('list')
  await go('DECKS')
  await button('新しいデッキ').click()
  await capture('select')
  await button('チャンネルを指定せずに作る').click()
  await expect(button('チャンネルを指定せずに作る')).toHaveCount(0)
  await capture('edit')
  await go('DECKS')
  await expect(page.getByRole('heading', { name: /無題/ })).toBeVisible()
  await capture('decks')
  await go('HOME')
  await capture('recent')
  await button('前回のデッキを開く').click()
  await expect(button('デッキ一覧に戻る')).toBeVisible()
  await go('HOME')
  await page.getByRole('button', { name: /無題/ }).first().click()
  await expect(button('デッキ一覧に戻る')).toBeVisible()
})

function testWave() {
  const samples = 8000
  const wave = Buffer.alloc(44 + samples * 2)
  wave.write('RIFF', 0)
  wave.writeUInt32LE(wave.length - 8, 4)
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20)
  wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(8000, 24)
  wave.writeUInt32LE(16000, 28)
  wave.writeUInt16LE(2, 32)
  wave.writeUInt16LE(16, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(samples * 2, 40)
  return wave
}

test('PCの一人回しでフォルダ内のBGMを選び、端末内で再生・停止できる', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc')
  const folder = testInfo.outputPath('bgm')
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, '練習用.wav'), testWave())
  await writeFile(path.join(folder, '関係ない.txt'), 'test')

  await loadApp(page, dummyMatch().cards)
  await page.getByRole('button', { name: 'メニュー', exact: true }).click()
  await page.getByRole('button', { name: 'BATTLE', exact: true }).click()
  const preparation = page.locator('section').filter({ has: page.getByRole('heading', { name: '対戦準備', exact: true }) })
  const bgm = preparation.getByRole('button', { name: 'BGM', exact: true })
  await expect(bgm).toBeVisible()
  const startBox = (await preparation.getByRole('button', { name: '対戦を開始' }).boundingBox())!
  const bgmBox = (await bgm.boundingBox())!
  expect(bgmBox.x).toBeGreaterThan(startBox.x + startBox.width)
  expect(Math.abs(bgmBox.y + bgmBox.height / 2 - startBox.y - startBox.height / 2)).toBeLessThan(2)
  await bgm.click()
  const dialog = page.getByRole('dialog', { name: '対戦のBGM' })
  const picker = page.waitForEvent('filechooser')
  await dialog.getByRole('button', { name: 'フォルダを選ぶ' }).click()
  await (await picker).setFiles(folder)
  const opening = dialog.getByRole('combobox', { name: '通常の曲', exact: true })
  await expect(opening.getByRole('option')).toHaveCount(1)
  await expect(opening.getByRole('option')).toContainText('練習用.wav')
  await expect(dialog.getByRole('combobox', { name: '終盤の曲（任意）', exact: true })).toHaveValue('-1')
  await dialog.getByRole('button', { name: '再生', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '一時停止' })).toBeVisible()
  const audio = page.locator('audio')
  expect(await audio.evaluate(player => ({
    local: player.currentSrc.startsWith('blob:'), loop: player.loop, volume: player.volume,
  }))).toEqual({ local: true, loop: true, volume: 0.35 })
  await dialog.getByRole('button', { name: '一時停止' }).click()
  await expect(dialog.getByRole('button', { name: '再生', exact: true })).toBeVisible()
})

test('スマホ幅では一人回しの案内を表示し横にはみ出さない', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile')
  await loadApp(page, dummyMatch().cards)
  await page.getByRole('button', { name: /一人回し/ }).first().click()
  await expect(page.getByText('一人回しの盤面はPC向けです。')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.screenshot({ path: testInfo.outputPath('battle-mobile.png'), fullPage: true })
})

