// Tests for the server-side lookup handler (no network): `npm run test:api`
import assert from 'node:assert/strict'
import { buildUpstream, clearApiCache, handleMediaApi, overLimit, RATE_MAX, RATE_WINDOW_MS } from '../api/index.ts'

const env = { TMDB_TOKEN: 'tok', METRON_USERNAME: 'raul', METRON_PASSWORD: 'pw', RAWG_API_KEY: 'rk', COMICVINE_API_KEY: 'ck' }
const calls: { url: string; headers: Record<string, string> }[] = []
const fakeFetch = (async (url: string, init: { headers: Record<string, string> }) => {
  calls.push({ url, headers: init.headers })
  return new Response(JSON.stringify({ ok: true, url }), { status: 200, headers: { 'content-type': 'application/json' } })
}) as unknown as typeof fetch

const up = (r: string, e = env) => buildUpstream(r, e) as { url: string; headers: Record<string, string> }

// TMDB uses a bearer token, never puts it in the URL
{
  const u = up('tmdb/search/movie?query=dune')
  assert.equal(u.url, 'https://api.themoviedb.org/3/search/movie?query=dune')
  assert.equal(u.headers.Authorization, 'Bearer tok')
}
// TMDB v3 key fallback
assert.match(up('tmdb/search/tv?query=x', { TMDB_API_KEY: 'v3' } as never).url, /api_key=v3/)
// Steam needs no key
assert.equal(up('steam/storesearch?term=hades&cc=US').url, 'https://store.steampowered.com/api/storesearch?term=hades&cc=US')
// Metron: Basic auth header (never in the URL) + trailing slash
{
  const u = up('metron/series?name=saga')
  assert.equal(u.url, 'https://metron.cloud/api/series/?name=saga')
  assert.equal(u.headers.Authorization, `Basic ${btoa('raul:pw')}`)
  assert.ok(!u.url.includes('pw'))
  assert.equal(up('metron/series/1101/issue_list').url, 'https://metron.cloud/api/series/1101/issue_list/?')
}
// Optional extras
assert.equal(up('rawg/games?search=hades').url, 'https://api.rawg.io/api/games?search=hades&key=rk')
{
  const u = up('comicvine/search?query=saga&resources=volume')
  assert.equal(u.url, 'https://comicvine.gamespot.com/api/search/?query=saga&resources=volume&api_key=ck&format=json')
  assert.match(u.headers['User-Agent'], /MediaTracker/)
}
assert.equal((buildUpstream('rawg/games', {}) as { status: number }).status, 501)
// Keyless providers
assert.equal(up('openlibrary/search.json?q=dune').url, 'https://openlibrary.org/search.json?q=dune')
assert.equal(up('itunes/search?term=serial&media=podcast').url, 'https://itunes.apple.com/search?term=serial&media=podcast')
assert.equal(up('rss?url=https%3A%2F%2Ffeeds.example.com%2Fx.xml').url, 'https://feeds.example.com/x.xml')

// Missing keys → 501 with provider name; bad input → 4xx
assert.equal((buildUpstream('metron/series', {}) as { status: number }).status, 501)
assert.equal((buildUpstream('rss?url=file:///etc/passwd', env) as { status: number }).status, 400)
assert.equal((buildUpstream('tmdb/../secret', env) as { status: number }).status, 400)
assert.equal((buildUpstream('nope/x', env) as { status: number }).status, 404)
// RSS proxy only reaches public hosts (no localhost / private network), but ordinary names that merely look similar pass
for (const bad of ['http://localhost/x', 'http://127.0.0.1/x', 'http://192.168.12.192:5555/', 'http://10.0.0.1/', 'http://172.20.1.1/', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://[fd00::1]/', 'http://printer.local/', 'http://0.0.0.0/']) {
  assert.equal((buildUpstream(`rss?url=${encodeURIComponent(bad)}`, env) as { status: number }).status, 400, bad)
}
for (const ok of ['https://fcc.gov/feed', 'https://fdr.example.com/rss', 'https://172.217.1.1/x', 'https://local-news.com/rss']) {
  assert.equal((buildUpstream(`rss?url=${encodeURIComponent(ok)}`, env) as { url: string }).url, ok, ok)
}

// Rate limit: RATE_MAX per window per IP, then blocked; other IPs unaffected; resets after the window
{
  const t0 = 1_000_000
  for (let i = 0; i < RATE_MAX; i++) assert.equal(overLimit('1.2.3.4', t0 + i), false)
  assert.equal(overLimit('1.2.3.4', t0 + 500), true)
  assert.equal(overLimit('5.6.7.8', t0 + 500), false)
  assert.equal(overLimit('1.2.3.4', t0 + RATE_WINDOW_MS), false)
}

// Status and caching
{
  clearApiCache()
  const s = JSON.parse((await handleMediaApi('/status', { TMDB_TOKEN: 't' })).body)
  assert.deepEqual(s, { tmdb: true, steam: true, metron: false, rawg: false, comicvine: false, openlibrary: true, itunes: true, rss: true })
  const a = await handleMediaApi('/tmdb/search/movie?query=dune', env, fakeFetch)
  const b = await handleMediaApi('/tmdb/search/movie?query=dune', env, fakeFetch)
  assert.equal(a.status, 200)
  assert.equal(b.body, a.body)
  assert.equal(calls.length, 1, 'second identical request should be served from cache')
}
console.log('api handler tests passed ✔')

// Vercel entry: /api?route=<path>&<qs> is routed like the dev middleware
{
  const mod = await import('../api/index.ts')
  process.env.METRON_USERNAME = ''
  const r = await mod.default.fetch(new Request('https://x.vercel.app/api?route=status'))
  assert.equal(r.status, 200)
  assert.equal((await r.json()).openlibrary, true)
  const r2 = await mod.default.fetch(new Request('https://x.vercel.app/api?route=metron/series&name=saga'))
  assert.equal(r2.status, 501, 'no Metron login in env → 501')
  const r3 = await mod.default.fetch(new Request('https://x.vercel.app/api/status'))
  assert.equal(r3.status, 200, 'raw path also works')
  console.log('vercel entry tests passed ✔')
}
