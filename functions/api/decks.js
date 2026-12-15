const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0))
const parse = value => JSON.parse(new TextDecoder().decode(decode(value)))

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
  const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
  if (!env.DB || !env.GOOGLE_OWNER_SUB || !env.GOOGLE_CLIENT_ID) return reply({}, 503)
  if (!await owner(request.headers.get('Authorization'), env).catch(() => false)) return reply({}, 403)
  const id = env.GOOGLE_OWNER_SUB
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT revision, data FROM deck_sync WHERE owner = ?').bind(id).first()
    return reply(row ? { revision: row.revision, decks: JSON.parse(row.data) } : { revision: 0, decks: [] })
  }
  if (request.method !== 'PUT') return reply({}, 405)
  const body = await request.json().catch(() => null)
  if (!Array.isArray(body?.decks) || !Number.isSafeInteger(body.revision) || body.revision < 0) return reply({}, 400)
  const data = JSON.stringify(body.decks)
  if (new TextEncoder().encode(data).length > 1500000) return reply({}, 413)
  const result = body.revision === 0
    ? await env.DB.prepare('INSERT OR IGNORE INTO deck_sync(owner, revision, data) VALUES (?, 1, ?)').bind(id, data).run()
    : await env.DB.prepare('UPDATE deck_sync SET revision = revision + 1, data = ? WHERE owner = ? AND revision = ?').bind(data, id, body.revision).run()
  return result.meta.changes === 1 ? reply({ revision: body.revision + 1 }) : reply({}, 409)
}
