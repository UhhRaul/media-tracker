/**
 * Server-side half of the media lookups. Runs inside the Vite dev/preview server (see vite.config.ts)
 * and is written so the same function can back a serverless route when the app is hosted.
 *
 * Why a server step at all:
 *  - API keys stay out of the browser bundle (they're read from .env.local, never VITE_-prefixed).
 *  - Comic Vine (and sometimes RAWG) don't send CORS headers, and Comic Vine needs a real User-Agent.
 *
 * Routes (all GET, under /api/):
 *   status                      → which providers are usable
 *   tmdb/<path>?…               → https://api.themoviedb.org/3/<path>
 *   rawg/<path>?…               → https://api.rawg.io/api/<path>
 *   comicvine/<path>?…          → https://comicvine.gamespot.com/api/<path>
 *   openlibrary/<path>?…        → https://openlibrary.org/<path>
 *   itunes/<path>?…             → https://itunes.apple.com/<path>
 *   rss?url=<feed url>          → the raw podcast RSS feed
 */

export interface ApiEnv {
  TMDB_TOKEN?: string // TMDB "API Read Access Token" (v4) — preferred
  TMDB_API_KEY?: string // or the v3 "API Key"
  RAWG_API_KEY?: string
  COMICVINE_API_KEY?: string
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
    case 'rawg': {
      if (!env.RAWG_API_KEY) return json(501, { error: 'RAWG key not set', provider })
      params.set('key', env.RAWG_API_KEY)
      return { url: `https://api.rawg.io/api/${rest}?${params}`, headers }
    }
    case 'comicvine': {
      if (!env.COMICVINE_API_KEY) return json(501, { error: 'Comic Vine key not set', provider })
      params.set('api_key', env.COMICVINE_API_KEY)
      params.set('format', 'json')
      // Comic Vine paths end in a slash (e.g. search/, volume/4050-1234/)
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
