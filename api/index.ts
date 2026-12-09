/**
 * Server-side half of the media lookups.
 *  - Locally: vite.config.ts plugs handleMediaApi() into the dev/preview server.
 *  - On Vercel: this file is the serverless function (default export below). vercel.json rewrites
 *    /api/<anything> here as ?route=<anything>. Keys come from the project's Environment Variables.
 * Kept as ONE self-contained file on purpose: Vercel compiles it on its own, so no local imports.
 *
 * Why a server step at all:
 *  - API keys stay out of the browser bundle (they're read from .env.local, never VITE_-prefixed).
 *  - Steam and Metron don't send CORS headers; Metron uses HTTP Basic auth that must stay server-side.
 *
 * Routes (all GET, under /api/):
 *   status                      → which providers are usable
 *   tmdb/<path>?…               → https://api.themoviedb.org/3/<path>
 *   steam/<path>?…              → https://store.steampowered.com/api/<path>   (no key)
 *   metron/<path>?…             → https://metron.cloud/api/<path>              (Basic auth)
 *   rawg/<path>?…               → https://api.rawg.io/api/<path>               (optional key)
 *   comicvine/<path>?…          → https://comicvine.gamespot.com/api/<path>    (optional key, needs a real User-Agent)
 *   openlibrary/<path>?…        → https://openlibrary.org/<path>
 *   itunes/<path>?…             → https://itunes.apple.com/<path>
 *   rss?url=<feed url>          → the raw podcast RSS feed
 */

export interface ApiEnv {
  TMDB_TOKEN?: string // TMDB "API Read Access Token" (v4) — preferred
  TMDB_API_KEY?: string // or the v3 "API Key"
  METRON_USERNAME?: string // metron.cloud account (comics)
  METRON_PASSWORD?: string
  RAWG_API_KEY?: string // optional extra game source
  COMICVINE_API_KEY?: string // optional extra comic source
}

export interface ApiResponse {
  status: number
  contentType: string
  body: string
}

type Fetch = typeof fetch

const USER_AGENT = 'MediaTracker/0.1 (personal media tracking app)'
const TTL_MS = 10 * 60 * 1000
const cache = new Map<string, { at: number; res: ApiResponse }>()

const json = (status: number, data: unknown): ApiResponse => ({ status, contentType: 'application/json', body: JSON.stringify(data) })

export function providerStatus(env: ApiEnv) {
  return {
    tmdb: !!(env.TMDB_TOKEN || env.TMDB_API_KEY),
    steam: true,
    metron: !!(env.METRON_USERNAME && env.METRON_PASSWORD),
    rawg: !!env.RAWG_API_KEY,
    comicvine: !!env.COMICVINE_API_KEY,
    openlibrary: true,
    itunes: true,
    rss: true,
  }
}

/** Build the upstream request for a route, or an error response. Exported for tests. */
export function buildUpstream(
  route: string,
  env: ApiEnv,
): { url: string; headers: Record<string, string> } | ApiResponse {
  const q = route.indexOf('?')
  const path = (q === -1 ? route : route.slice(0, q)).replace(/^\/+/, '')
  const params = new URLSearchParams(q === -1 ? '' : route.slice(q + 1))
  const [provider, ...restParts] = path.split('/')
  const rest = restParts.join('/')
  if (rest.split('/').some((seg) => seg === '..' || seg === '.')) return json(400, { error: 'Bad path' })
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT, Accept: 'application/json' }

  switch (provider) {
    case 'tmdb': {
      if (env.TMDB_TOKEN) headers.Authorization = `Bearer ${env.TMDB_TOKEN}`
      else if (env.TMDB_API_KEY) params.set('api_key', env.TMDB_API_KEY)
      else return json(501, { error: 'TMDB key not set', provider })
      return { url: `https://api.themoviedb.org/3/${rest}?${params}`, headers }
    }
    case 'steam':
      return { url: `https://store.steampowered.com/api/${rest}?${params}`, headers }
    case 'metron': {
      if (!env.METRON_USERNAME || !env.METRON_PASSWORD) return json(501, { error: 'Metron login not set', provider })
      headers.Authorization = `Basic ${btoa(`${env.METRON_USERNAME}:${env.METRON_PASSWORD}`)}`
      // Metron paths end in a slash (e.g. series/, series/123/issue_list/)
      const p = rest.endsWith('/') ? rest : `${rest}/`
      return { url: `https://metron.cloud/api/${p}?${params}`, headers }
    }
    case 'rawg': {
      if (!env.RAWG_API_KEY) return json(501, { error: 'RAWG key not set', provider })
      params.set('key', env.RAWG_API_KEY)
      return { url: `https://api.rawg.io/api/${rest}?${params}`, headers }
    }
    case 'comicvine': {
      if (!env.COMICVINE_API_KEY) return json(501, { error: 'Comic Vine key not set', provider })
      params.set('api_key', env.COMICVINE_API_KEY)
      params.set('format', 'json')
      const p = rest.endsWith('/') ? rest : `${rest}/`
      return { url: `https://comicvine.gamespot.com/api/${p}?${params}`, headers }
    }
    case 'openlibrary':
      return { url: `https://openlibrary.org/${rest}?${params}`, headers }
    case 'itunes':
      return { url: `https://itunes.apple.com/${rest}?${params}`, headers }
    case 'rss': {
      const feed = params.get('url') ?? ''
      if (!/^https?:\/\//i.test(feed)) return json(400, { error: 'Missing or invalid feed url' })
      // Public feeds only: never let the proxy be pointed at localhost or private-network addresses.
      let host = ''
      try {
        host = new URL(feed).hostname.toLowerCase().replace(/^\[|\]$/g, '')
      } catch {
        return json(400, { error: 'Missing or invalid feed url' })
      }
      const privateV4OrName = /^(localhost$|.*\.localhost$|.*\.local$|.*\.internal$|0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/
      const privateV6 = /^(::1?$|::ffff:|f[cd][0-9a-f]{0,2}:|fe80:)/
      if (host.includes(':') ? privateV6.test(host) : privateV4OrName.test(host)) {
        return json(400, { error: 'Feed url must be a public address' })
      }
      return { url: feed, headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/xml, text/xml, */*' } }
    }
    default:
      return json(404, { error: `Unknown provider "${provider}"` })
  }
}

export async function handleMediaApi(route: string, env: ApiEnv, fetchImpl: Fetch = fetch): Promise<ApiResponse> {
  const clean = route.replace(/^\/+/, '')
  if (clean === 'status' || clean.startsWith('status?')) return json(200, providerStatus(env))

  const up = buildUpstream(clean, env)
  if ('status' in up) return up

  const hit = cache.get(up.url)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.res

  try {
    const r = await fetchImpl(up.url, { headers: up.headers, signal: AbortSignal.timeout(15_000) })
    const body = await r.text()
    const res: ApiResponse = { status: r.status, contentType: r.headers.get('content-type') ?? 'application/json', body }
    if (r.ok) cache.set(up.url, { at: Date.now(), res })
    return res
  } catch (e) {
    return json(502, { error: `Upstream request failed: ${(e as Error).message}` })
  }
}

export function clearApiCache() {
  cache.clear()
}

/**
 * Basic abuse limit now that other people can use the site: each visitor (by IP) gets RATE_MAX lookups per
 * RATE_WINDOW_MS. Typing a title fires a few lookups per pause, so real use stays far under it. In-memory per
 * function instance, so it's best-effort (a determined abuser spread over instances gets more), which is enough
 * to stop a script from burning through the TMDB/Metron/Comic Vine quotas. Exported for tests.
 */
export const RATE_MAX = 120
export const RATE_WINDOW_MS = 60_000
const hits = new Map<string, { start: number; n: number }>()
export function overLimit(ip: string, now = Date.now()): boolean {
  const h = hits.get(ip)
  if (!h || now - h.start >= RATE_WINDOW_MS) {
    if (hits.size > 5000) hits.clear() // keep memory bounded
    hits.set(ip, { start: now, n: 1 })
    return false
  }
  h.n++
  return h.n > RATE_MAX
}

/** Vercel entry point (Web-standard fetch handler). */
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 })
    const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    if (overLimit(ip)) {
      return new Response(JSON.stringify({ error: 'Too many lookups. Wait a minute and try again.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '60', 'Cache-Control': 'no-store' },
      })
    }
    const url = new URL(request.url)
    // vercel.json sends /api/<path>?<qs> here as /api?route=<path>&<qs>; fall back to the raw path.
    let path = url.searchParams.get('route') ?? url.pathname.replace(/^\/api\/?/, '')
    url.searchParams.delete('route')
    // Some rewrite styles also add a `path` param mirroring the route; drop it so it isn't forwarded.
    if (url.searchParams.get('path') === path) url.searchParams.delete('path')
    path = path.replace(/^\/+/, '')
    const qs = url.searchParams.toString()
    const env: ApiEnv = {
      TMDB_TOKEN: process.env.TMDB_TOKEN,
      TMDB_API_KEY: process.env.TMDB_API_KEY,
      METRON_USERNAME: process.env.METRON_USERNAME,
      METRON_PASSWORD: process.env.METRON_PASSWORD,
      RAWG_API_KEY: process.env.RAWG_API_KEY,
      COMICVINE_API_KEY: process.env.COMICVINE_API_KEY,
    }
    const out = await handleMediaApi(qs ? `${path}?${qs}` : path, env)
    return new Response(out.body, { status: out.status, headers: { 'Content-Type': out.contentType, 'Cache-Control': 'no-store' } })
  },
}
