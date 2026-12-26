const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0))
const parse = value => JSON.parse(new TextDecoder().decode(decode(value)))
const sessionCookie = '__Host-nijitool-session'
const sessionSeconds = 30 * 24 * 60 * 60

async function sessionHash(token) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

function sessionToken(request) {
  const value = request.headers.get('Cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${sessionCookie}=`))?.slice(sessionCookie.length + 1)
  return value && /^[a-f0-9-]{73}$/.test(value) ? value : null
}

function cookie(value, age) {
  return `${sessionCookie}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Strict`
}

async function owner(token, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_OWNER_SUB || !token?.startsWith('Bearer ')) return false
  const segments = token.slice(7).split('.')
  if (segments.length !== 3) return false
  const [header, payload, signature] = segments
  const { alg, kid } = parse(header)
  const claims = parse(payload)
  if (alg !== 'RS256' || !kid || claims.aud !== env.GOOGLE_CLIENT_ID || claims.sub !== env.GOOGLE_OWNER_SUB
    || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
    || !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000) return false
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs')
  if (!response.ok) throw new Error('Google keys unavailable')
  const { keys } = await response.json()
  const jwk = keys.find(item => item.kid === kid)
  if (!jwk) return false
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(signature), new TextEncoder().encode(header + '.' + payload))
}

export async function onRequest({ request, env }) {
  const reply = (data, status = 200, headers = {}) => Response.json(data, {
    status, headers: { 'Cache-Control': 'no-store', ...headers },
  })
  if (!env.DB || !env.GOOGLE_OWNER_SUB || !env.GOOGLE_CLIENT_ID) return reply({}, 503)
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(request.method)) return reply({}, 405)
  if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) return reply({}, 403)
  const id = env.GOOGLE_OWNER_SUB
  // カードのお気に入り・所持枚数・買い物メモは、同じ表の別の行にデッキと分けて保存する（版番号も別）
  const kind = new URL(request.url).searchParams.get('kind')
  const field = ['favorites', 'owned', 'shopping', 'memos', 'prices', 'sell'].includes(kind) ? kind : 'decks'
  const key = field === 'decks' ? id : `${id}:${field}`
  const validItem = {
    decks: () => true,
    favorites: item => typeof item === 'string',
    owned: item => Array.isArray(item) && item.length === 2 && typeof item[0] === 'string'
      && Number.isInteger(item[1]) && item[1] >= 1 && item[1] <= 99,
    shopping: item => typeof item?.id === 'string' && item.id.length > 0 && item.id.length <= 200
      && typeof item.bought === 'boolean' && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99
      && (item.text === undefined || (typeof item.text === 'string' && item.text.length <= 100))
      && (item.memoId === undefined || (typeof item.memoId === 'string' && item.memoId.length <= 100))
      && (item.price === undefined || (Number.isInteger(item.price) && item.price >= 0 && item.price <= 9999999)),
    memos: item => typeof item?.id === 'string' && item.id.length > 0 && item.id.length <= 100
      && typeof item.name === 'string' && item.name.length <= 50,
    prices: item => Array.isArray(item) && item.length === 2 && typeof item[0] === 'string'
      && Number.isInteger(item[1]) && item[1] >= 0 && item[1] <= 9999999,
    sell: item => typeof item?.id === 'string' && item.id.length > 0 && item.id.length <= 200
      && ['item', 'offer', 'shop'].includes(item.type) && typeof item.updatedAt === 'string'
      && (item.price === undefined || (Number.isInteger(item.price) && item.price >= 0 && item.price <= 9999999))
      && (item.quantity === undefined || (Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99))
      && [item.shop, item.name].every(text => text === undefined || (typeof text === 'string' && text.length <= 30)),
  }[field]
  const token = sessionToken(request)
  const hash = token ? await sessionHash(token) : null
  const now = Math.floor(Date.now() / 1000)

  if (request.method === 'POST') {
    if (!await owner(request.headers.get('Authorization'), env).catch(() => false)) return reply({}, 403)
    const next = `${crypto.randomUUID()}-${crypto.randomUUID()}`
    await env.DB.batch([
      env.DB.prepare('DELETE FROM deck_sync_sessions WHERE expires_at <= ?').bind(now),
      env.DB.prepare('DELETE FROM deck_sync_sessions WHERE token_hash = ? AND owner = ?').bind(hash, id),
      env.DB.prepare('INSERT INTO deck_sync_sessions (token_hash, owner, expires_at) VALUES (?, ?, ?)')
        .bind(await sessionHash(next), id, now + sessionSeconds),
    ])
    return reply({}, 200, { 'Set-Cookie': cookie(next, sessionSeconds) })
  }
  if (request.method === 'DELETE') {
    if (hash) await env.DB.prepare('DELETE FROM deck_sync_sessions WHERE token_hash = ? AND owner = ?').bind(hash, id).run()
    return reply({}, 200, { 'Set-Cookie': cookie('', 0) })
  }
  if (!hash || !await env.DB.prepare('SELECT 1 FROM deck_sync_sessions WHERE token_hash = ? AND owner = ? AND expires_at > ?')
    .bind(hash, id, now).first()) return reply({}, 401)

  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT revision, data FROM deck_sync WHERE owner = ?').bind(key).first()
    const knownRevision = new URL(request.url).searchParams.get('knownRevision')
    if (row && knownRevision === String(row.revision)) return reply({ owner: id, revision: row.revision, unchanged: true })
    return reply({ owner: id, revision: row?.revision ?? 0, [field]: row ? JSON.parse(row.data) : [] })
  }
  const body = await request.json().catch(() => null)
  if (!Array.isArray(body?.[field]) || !body[field].every(validItem) || !Number.isSafeInteger(body.revision) || body.revision < 0) return reply({}, 400)
  const data = JSON.stringify(body[field])
  if (new TextEncoder().encode(data).length > 1500000) return reply({}, 413)
  const result = body.revision === 0
    ? await env.DB.prepare('INSERT OR IGNORE INTO deck_sync(owner, revision, data) VALUES (?, 1, ?)').bind(key, data).run()
    : await env.DB.prepare('UPDATE deck_sync SET revision = revision + 1, data = ? WHERE owner = ? AND revision = ?').bind(data, key, body.revision).run()
  return result.meta.changes === 1 ? reply({ revision: body.revision + 1 }) : reply({}, 409)
}
