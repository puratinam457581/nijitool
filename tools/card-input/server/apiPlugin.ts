// カード入力ページ専用のAPI（/api/...）。Viteの開発サーバーにだけ生やす。本番ビルドはしないツールなので、
// ここでNode.jsのfsを使ってprivate-data/を直接読み書きする
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { deployToProduction } from './deploy.ts'
import {
  addBracketTemplate,
  addCardImage,
  addColorCardImage,
  addLiverCandidate,
  addTagCandidate,
  coverImageFile,
  createProduct,
  deleteCard,
  findTagsForName,
  listProductCodes,
  rawImageFile,
  readCandidates,
  readProductDetail,
  readProductSummary,
  removeBracketTemplate,
  updateProductMeta,
  writeCard,
  writeCoverImage,
  writeStatus,
} from './store.ts'
import type { Card, CardClass, CardType, Color, PrintingKind } from '../src/types'
import { pendingEffect, revision } from '../src/lib/battleSuggestions.ts'
import { definitionErrors } from '../../../src/lib/battle/definition.ts'

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(text)
}

function sendError(res: ServerResponse, status: number, message: string): void {
  sendJson(res, status, { error: message })
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(chunk as Buffer)
  }
  const text = Buffer.concat(chunks).toString('utf-8')
  return text ? JSON.parse(text) : {}
}

type Handler = (req: IncomingMessage, res: ServerResponse, params: string[]) => Promise<void>

interface Route {
  method: string
  pattern: RegExp
  handler: Handler
}

const routes: Route[] = [
  {
    method: 'GET',
    pattern: /^\/api\/battle-review$/,
    handler: async (_req, res) => {
      const products = await Promise.all((await listProductCodes()).map(readProductDetail))
      sendJson(res, 200, products.flatMap(product => product.cards.filter(pendingEffect).map(card => ({
        code: product.code, id: card.id, revision: revision(card), reason: card.battle?.note ?? '',
      }))))
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/battle-review$/,
    handler: async (req, res) => {
      const entries = await readJsonBody(req) as { code: string; id: string; revision: string; battle: Card['battle'] }[]
      if (!Array.isArray(entries)) return sendError(res, 400, '配列で指定してください')
      const results = []
      for (const entry of entries) {
        try {
          const product = await readProductDetail(entry.code)
          const card = product.cards.find(item => item.id === entry.id)
          if (!card || !pendingEffect(card) || revision(card) !== entry.revision) throw new Error('更新済みのため保留')
          const definition = entry.battle
          if (!definition || (definition.status === 'none' && definition.effects.length)) throw new Error('登録状態を確認してください')
          const errors = definitionErrors(definition.effects.length ? { ...definition, status: 'ready' } : definition)
          if (!['ready', 'none', 'missing', 'ruling'].includes(definition.status)) throw new Error('登録状態を確認してください')
          if (errors.length) throw new Error(errors.join('／'))
          await writeCard(entry.code, { ...card, battle: entry.battle }, card)
          results.push({ id: entry.id, saved: true })
        } catch (error) {
          results.push({ id: entry?.id, saved: false, reason: String(error) })
        }
      }
      sendJson(res, 200, results)
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/products$/,
    handler: async (_req, res) => {
      const codes = await listProductCodes()
      const summaries = await Promise.all(codes.map((code) => readProductSummary(code)))
      sendJson(res, 200, summaries)
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/products\/([^/]+)$/,
    handler: async (_req, res, [code]) => {
      sendJson(res, 200, await readProductDetail(code))
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/products$/,
    handler: async (req, res) => {
      const body = (await readJsonBody(req)) as { code?: string; name?: string; releaseDate?: string }
      if (!body.code?.trim() || !body.name?.trim() || !body.releaseDate?.trim()) {
        sendError(res, 400, '商品コード・商品名・発売日を入力してください')
        return
      }
      await createProduct(body.code.trim(), body.name.trim(), body.releaseDate.trim())
      sendJson(res, 200, await readProductSummary(body.code.trim()))
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/products\/([^/]+)\/meta$/,
    handler: async (req, res, [code]) => {
      const body = (await readJsonBody(req)) as { name?: string; releaseDate?: string }
      if (!body.name?.trim() || !body.releaseDate?.trim()) {
        sendError(res, 400, '商品名・発売日を入力してください')
        return
      }
      await updateProductMeta(code, body.name.trim(), body.releaseDate.trim())
      sendJson(res, 200, await readProductSummary(code))
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/products\/([^/]+)\/cover$/,
    handler: async (req, res, [code]) => {
      const body = (await readJsonBody(req)) as { imageBase64?: string }
      if (!body.imageBase64) {
        sendError(res, 400, '画像データがありません')
        return
      }
      const imageBuffer = Buffer.from(body.imageBase64, 'base64')
      if (imageBuffer.length === 0) {
        sendError(res, 400, '画像データが空です')
        return
      }
      await writeCoverImage(code, imageBuffer)
      sendJson(res, 200, { ok: true })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/products\/([^/]+)\/cards\/([^/]+)$/,
    handler: async (req, res, [code, cardId]) => {
      const { previous, ...body } = (await readJsonBody(req)) as Card & { previous?: Card }
      if (body.id !== cardId) {
        sendError(res, 400, 'カード番号が一致しません')
        return
      }
      if (body.battle) {
        const errors = definitionErrors(body.battle)
        if (errors.length) {
          sendError(res, 400, errors.join('／'))
          return
        }
      }
      await writeCard(code, body, previous)
      sendJson(res, 200, { ok: true })
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/products\/([^/]+)\/cards\/([^/]+)$/,
    handler: async (_req, res, [code, cardId]) => {
      await deleteCard(code, cardId)
      sendJson(res, 200, { ok: true })
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/products\/([^/]+)\/card-images$/,
    handler: async (req, res, [code]) => {
      const body = (await readJsonBody(req)) as {
        cardId?: string
        type?: CardType
        classes?: CardClass[]
        printingKind?: PrintingKind
        imageBase64?: string
      }
      if (!body.cardId || !body.type || !body.classes || !body.printingKind || !body.imageBase64) {
        sendError(res, 400, '必要な項目が不足しています')
        return
      }
      const imageBuffer = Buffer.from(body.imageBase64, 'base64')
      if (imageBuffer.length === 0) {
        sendError(res, 400, '画像データが空です')
        return
      }
      const result = await addCardImage(code, {
        cardId: body.cardId,
        type: body.type,
        classes: body.classes,
        printingKind: body.printingKind,
        imageBuffer,
      })
      sendJson(res, 200, { ok: true, ...result })
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/products\/([^/]+)\/color-card-images$/,
    handler: async (req, res, [code]) => {
      const body = (await readJsonBody(req)) as {
        cardId?: string
        color?: Color
        printingId?: string
        imageBase64?: string
      }
      if (!body.cardId || !body.color || !body.imageBase64) {
        sendError(res, 400, '必要な項目が不足しています')
        return
      }
      const imageBuffer = Buffer.from(body.imageBase64, 'base64')
      if (imageBuffer.length === 0) {
        sendError(res, 400, '画像データが空です')
        return
      }
      const result = await addColorCardImage(code, {
        cardId: body.cardId,
        color: body.color,
        printingId: body.printingId,
        imageBuffer,
      })
      sendJson(res, 200, { ok: true, ...result })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/products\/([^/]+)\/status\/([^/]+)$/,
    handler: async (req, res, [code, cardId]) => {
      const body = (await readJsonBody(req)) as { needsReview: boolean; memo: string }
      await writeStatus(code, cardId, { needsReview: !!body.needsReview, memo: body.memo ?? '' })
      sendJson(res, 200, { ok: true })
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/candidates$/,
    handler: async (_req, res) => {
      sendJson(res, 200, await readCandidates())
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/candidates\/livers$/,
    handler: async (req, res) => {
      const body = (await readJsonBody(req)) as { name: string; nameKana: string }
      sendJson(res, 200, await addLiverCandidate(body))
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/candidates\/tags$/,
    handler: async (req, res) => {
      const body = (await readJsonBody(req)) as { tag: string }
      sendJson(res, 200, await addTagCandidate(body.tag))
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/candidates\/bracket-templates$/,
    handler: async (req, res) => {
      const body = (await readJsonBody(req)) as { label: string; kind: 'fixed' | 'trigger' }
      sendJson(res, 200, await addBracketTemplate(body))
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/candidates\/bracket-templates\/([^/]+)$/,
    handler: async (_req, res, [label]) => {
      sendJson(res, 200, await removeBracketTemplate(label))
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/name-tags\/([^/]+)$/,
    handler: async (_req, res, [name]) => {
      sendJson(res, 200, { tags: await findTagsForName(name) })
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/deploy$/,
    handler: async (req, res) => {
      const body = (await readJsonBody(req)) as { password?: string }
      if (!body.password) {
        sendError(res, 400, 'パスワードが入力されていません')
        return
      }
      const result = await deployToProduction(body.password)
      sendJson(res, 200, result)
    },
  },
  {
    method: 'GET',
    pattern: /^\/raw-image\/([^/]+)\/([^/]+)$/,
    handler: async (_req, res, [code, printingId]) => {
      const file = await rawImageFile(code, printingId)
      if (!file) {
        sendError(res, 404, '画像が見つかりません')
        return
      }
      const { createReadStream } = await import('node:fs')
      res.statusCode = 200
      res.setHeader('Content-Type', 'image/webp')
      createReadStream(file).pipe(res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/raw-cover\/([^/]+)$/,
    handler: async (_req, res, [code]) => {
      const file = await coverImageFile(code)
      if (!file) {
        sendError(res, 404, '画像が見つかりません')
        return
      }
      const { createReadStream } = await import('node:fs')
      res.statusCode = 200
      res.setHeader('Content-Type', 'image/webp')
      createReadStream(file).pipe(res)
    },
  },
]

export function cardInputApiPlugin(): Plugin {
  return {
    name: 'card-input-api',
    configureServer(server) {
      const middleware: Connect.NextHandleFunction = (req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        const route = routes.find((r) => r.method === req.method && r.pattern.test(url))
        if (!route) {
          next()
          return
        }
        const match = route.pattern.exec(url)
        const params = (match?.slice(1) ?? []).map((value) => decodeURIComponent(value))
        route.handler(req, res, params).catch((error) => {
          sendError(res, 500, error instanceof Error ? error.message : String(error))
        })
      }
      server.middlewares.use(middleware)
    },
  }
}
