import type { Category, MediaMeta } from '../types'

/**
 * Online lookups (client side). Every request goes to our own /api/* routes, which the server step
 * (api/index.ts) forwards to the real database with the API key attached.
 *
 * Every category has a priority list of sources (SOURCES_FOR). All the ones that are set up are searched at
 * once and their results are merged (mergeResults: interleaved, duplicates folded together):
 *   movie, tv → TMDB      book → Open Library      podcast → iTunes (+ RSS feed for episode titles)
 *   game  → Steam (no key) + RAWG (optional key)
 *   comic → Metron (optional login) + Comic Vine (optional key), topped up with Open Library collected editions
 *
 * Parsers are pure and exported so they can be tested with fixture JSON.
 */

export type ProviderKey = 'tmdb' | 'openlibrary' | 'metron' | 'steam' | 'itunes' | 'rawg' | 'comicvine'
export type LookupStatus = Record<ProviderKey | 'rss', boolean>

/** Sources per category, best first. Unconfigured ones are skipped. */
export const SOURCES_FOR: Record<Category, ProviderKey[]> = {
  movie: ['tmdb'],
  tv: ['tmdb'],
  book: ['openlibrary'],
  comic: ['metron', 'comicvine', 'openlibrary'],
  game: ['steam', 'rawg'],
  podcast: ['itunes'],
}

/** Main source per category (kept for display/back-compat). */
export const PROVIDER_FOR: Record<Category, ProviderKey> = {
  movie: 'tmdb',
  tv: 'tmdb',
  book: 'openlibrary',
  comic: 'metron',
  game: 'steam',
  podcast: 'itunes',
}

export const PROVIDER_INFO: Record<ProviderKey, { name: string; covers: string; keyUrl: string | null; envVar: string | null; attribution: string }> = {
  tmdb: { name: 'TMDB', covers: 'Movies & TV', keyUrl: 'https://www.themoviedb.org/settings/api', envVar: 'TMDB_TOKEN', attribution: 'https://www.themoviedb.org' },
  steam: { name: 'Steam', covers: 'Games', keyUrl: null, envVar: null, attribution: 'https://store.steampowered.com' },
  rawg: { name: 'RAWG', covers: 'Games (extra, adds console games)', keyUrl: 'https://rawg.io/apidocs', envVar: 'RAWG_API_KEY', attribution: 'https://rawg.io' },
  comicvine: { name: 'Comic Vine', covers: 'Comics (extra)', keyUrl: 'https://comicvine.gamespot.com/api/', envVar: 'COMICVINE_API_KEY', attribution: 'https://comicvine.gamespot.com' },
  metron: { name: 'Metron', covers: 'Comics', keyUrl: 'https://metron.cloud/accounts/signup/', envVar: 'METRON_USERNAME + METRON_PASSWORD', attribution: 'https://metron.cloud' },
  openlibrary: { name: 'Open Library', covers: 'Books', keyUrl: null, envVar: null, attribution: 'https://openlibrary.org' },
  itunes: { name: 'iTunes', covers: 'Podcasts', keyUrl: null, envVar: null, attribution: 'https://podcasts.apple.com' },
}

export interface LookupResult {
  key: string
  title: string
  coverUrl: string
  /** "2021 · HBO" style line for the picker */
  subtitle: string
  meta: MediaMeta
  /** suggested total chapters/issues/episodes (null = unknown) */
  total: number | null
  /** TV: true/false from TMDB status; null = unknown */
  seriesEnded: boolean | null
  rssUrl: string
}

export class LookupError extends Error {
  kind: 'unavailable' | 'nokey' | 'failed'
  constructor(kind: 'unavailable' | 'nokey' | 'failed', message: string) {
    super(message)
    this.kind = kind
  }
}

/** Can this category be searched with the current setup? (Comics fall back to Open Library.) */
export function canSearch(status: LookupStatus | null | undefined, category: Category): boolean {
  if (!status) return false
  return SOURCES_FOR[category].some((k) => status[k])
}

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, '')

/**
 * Merge result lists from several sources (best source first): take one from each in turn, and fold
 * duplicates (same normalized title, and same year when both know it) into the first copy, borrowing the
 * other copy's cover/total/year if the first lacks them.
 */
export function mergeResults(lists: LookupResult[][], limit = 10): LookupResult[] {
  const out: { r: LookupResult; rank: number }[] = []
  // Fill gaps in `base` from `other` (base keeps its source/link).
  const fold = (base: LookupResult, other: LookupResult): LookupResult => {
    const r = { ...base, meta: { ...base.meta } }
    if (!r.coverUrl && other.coverUrl) r.coverUrl = other.coverUrl
    if (r.total == null && other.total != null) r.total = other.total
    if (r.meta.year == null && other.meta.year != null) {
      r.meta.year = other.meta.year
      r.subtitle = sub(other.meta.year, r.subtitle)
    }
    if (!r.meta.creator && other.meta.creator) r.meta.creator = other.meta.creator
    return r
  }
  const longest = Math.max(0, ...lists.map((l) => l.length))
  for (let i = 0; i < longest; i++) {
    lists.forEach((list, rank) => {
      const r = list[i]
      if (!r) return
      const dup = out.find((o) => norm(o.r.title) === norm(r.title) && (o.r.meta.year == null || r.meta.year == null || o.r.meta.year === r.meta.year))
      if (!dup) out.push({ r: { ...r, meta: { ...r.meta } }, rank })
      else if (rank < dup.rank) Object.assign(dup, { r: fold(r, dup.r), rank }) // better source takes over, same spot
      else dup.r = fold(dup.r, r)
    })
  }
  return out.slice(0, limit).map((o) => o.r)
}

// ---------- transport ----------

let statusPromise: Promise<LookupStatus | null> | null = null

/** Which providers the server step can reach. null = no server step (e.g. the hosted preview). */
export function getLookupStatus(force = false): Promise<LookupStatus | null> {
  if (!statusPromise || force) {
    statusPromise = (async () => {
      try {
        const r = await fetch('/api/status', { signal: AbortSignal.timeout(4000) })
        if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null
        return (await r.json()) as LookupStatus
      } catch {
        return null
      }
    })()
  }
  return statusPromise
}

async function api<T>(path: string): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${path}`, { signal: AbortSignal.timeout(15000) })
  } catch {
    throw new LookupError('unavailable', 'Lookups are only available when the app runs with its server step (npm run dev).')
  }
  if (r.status === 501) throw new LookupError('nokey', "Search for this category isn't set up yet. See Import / Export → Search setup.")
  if (!r.ok) throw new LookupError('failed', `The lookup service answered ${r.status}.`)
  const text = await r.text()
  try {
    return JSON.parse(text) as T
  } catch {
    return text as unknown as T
  }
}

const enc = encodeURIComponent
const yearOf = (d: unknown) => {
  const m = typeof d === 'string' ? d.match(/^(\d{4})/) : null
  return m ? Number(m[1]) : typeof d === 'number' ? d : null
}
const sub = (...parts: (string | number | null | undefined)[]) => parts.filter((p) => p !== null && p !== undefined && p !== '').join(' · ')
const clip = (s: unknown, n = 600) => (typeof s === 'string' ? (s.length > n ? `${s.slice(0, n - 1)}…` : s) : '')

// ---------- parsers (pure) ----------

type Json = Record<string, unknown>
const arr = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : [])

export function parseTmdbSearch(data: Json, kind: 'movie' | 'tv'): LookupResult[] {
  return arr(data.results).map((r) => {
    const title = String((kind === 'movie' ? r.title : r.name) ?? '')
    const year = yearOf(kind === 'movie' ? r.release_date : r.first_air_date)
    return {
      key: `tmdb-${kind}-${r.id}`,
      title,
      coverUrl: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : '',
      subtitle: sub(year, kind === 'tv' ? 'TV' : null),
      meta: { source: 'tmdb', sourceId: String(r.id), year, creator: '', description: clip(r.overview), url: `https://www.themoviedb.org/${kind}/${r.id}` },
      total: null,
      seriesEnded: null,
      rssUrl: '',
    }
  })
}

/** TV details: seasons (specials dropped), network, ended status. */
export function parseTmdbTvDetails(data: Json): { seasons: { n: number; episodes: number }[]; creator: string; ended: boolean } {
  const seasons = arr(data.seasons)
    .map((s) => ({ n: Number(s.season_number), episodes: Number(s.episode_count) }))
    .filter((s) => s.n > 0 && Number.isFinite(s.episodes))
    .sort((a, b) => a.n - b.n)
  const network = arr(data.networks)[0]?.name
  const createdBy = arr(data.created_by)[0]?.name
  const status = String(data.status ?? '')
  return { seasons, creator: String(network ?? createdBy ?? ''), ended: status === 'Ended' || status === 'Canceled' }
}

export function parseTmdbSeason(data: Json): Map<number, string> {
  return new Map(arr(data.episodes).map((e) => [Number(e.episode_number), String(e.name ?? '')] as [number, string]).filter(([n, t]) => Number.isFinite(n) && t))
}

export function parseOpenLibrary(data: Json): LookupResult[] {
  return arr(data.docs).map((d) => {
    const year = yearOf(d.first_publish_year)
    const author = arr(d.author_name as unknown).length ? String((d.author_name as string[])[0]) : ''
    const key = String(d.key ?? '')
    return {
      key: `ol-${key}`,
      title: String(d.title ?? ''),
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '',
      subtitle: sub(year, author),
      meta: { source: 'openlibrary', sourceId: key, year, creator: author, description: '', url: `https://openlibrary.org${key}` },
      total: null,
      seriesEnded: null,
      rssUrl: '',
    }
  })
}

/** Metron series search (`/series/?name=`). List items have no image; the cover comes from enrichResult. */
export function parseMetronSeries(data: Json): LookupResult[] {
  return arr(data.results).map((v) => {
    const name = String(v.display_name ?? v.series ?? v.name ?? '')
    const year = typeof v.year_began === 'number' ? v.year_began : yearOf(String(v.year_began ?? ''))
    const count = Number(v.issue_count)
    const publisher = String(((v.publisher ?? {}) as Json).name ?? '')
    // display names look like "Saga (2012)" — keep the plain title for the entry
    const title = name.replace(/\s*\(\d{4}\)\s*$/, '')
    return {
      key: `metron-${v.id}`,
      title,
      coverUrl: '',
      subtitle: sub(year, publisher, Number.isFinite(count) && count > 0 ? `${count} issues` : null),
      meta: { source: 'metron', sourceId: String(v.id), year, creator: publisher, description: '', url: `https://metron.cloud/series/${v.id}/` },
      total: Number.isFinite(count) && count > 0 ? count : null,
      seriesEnded: null,
      rssUrl: '',
    }
  })
}

/** Metron series detail: status → ended?, publisher, description. */
export function parseMetronSeriesDetail(data: Json): { ended: boolean | null; creator: string; description: string } {
  const status = String(data.status ?? '')
  return {
    ended: status ? /complete|cancel|ended|finished|limited/i.test(status) : null,
    creator: String(((data.publisher ?? {}) as Json).name ?? ''),
    description: clip(data.desc),
  }
}

/** First issue's cover from `/series/{id}/issue_list/`. */
export function parseMetronFirstCover(data: Json): string {
  const first = arr(data.results).find((i) => i.image)
  return first ? String(first.image) : ''
}

/** Steam store search. Results come as `{ items: [...] }` (or a bare array). Portrait art, with header art as backup. */
export function parseSteam(data: Json | Json[]): LookupResult[] {
  const items = Array.isArray(data) ? data : arr(data.items)
  return items
    .filter((g) => (g.type ?? 'app') === 'app')
    .map((g) => {
      const id = String(g.id)
      const plats = (g.platforms ?? {}) as Record<string, boolean>
      const platforms = [plats.windows && 'Windows', plats.mac && 'Mac', plats.linux && 'Linux'].filter(Boolean).join(', ')
      return {
        key: `steam-${id}`,
        title: String(g.name ?? ''),
        coverUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`,
        subtitle: sub(platforms, g.metascore ? `Metascore ${g.metascore}` : null),
        meta: { source: 'steam', sourceId: id, year: null, creator: '', description: '', url: `https://store.steampowered.com/app/${id}/` },
        total: null,
        seriesEnded: null,
        rssUrl: '',
      }
    })
}

/** Steam portrait art is missing for some games; the wide header image always exists. */
export function steamFallbackCover(url: string): string | null {
  const m = url.match(/steam\/apps\/(\d+)\/library_600x900\.jpg/)
  return m ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${m[1]}/header.jpg` : null
}

export function parseComicVineSearch(data: Json): LookupResult[] {
  return arr(data.results).map((v) => {
    const img = (v.image ?? {}) as Json
    const publisher = String(((v.publisher ?? {}) as Json).name ?? '')
    const year = yearOf(v.start_year == null ? null : String(v.start_year))
    const count = Number(v.count_of_issues)
    return {
      key: `cv-${v.id}`,
      title: String(v.name ?? ''),
      coverUrl: String(img.medium_url ?? img.small_url ?? img.original_url ?? ''),
      subtitle: sub(year, publisher, Number.isFinite(count) && count > 0 ? `${count} issues` : null),
      meta: { source: 'comicvine', sourceId: String(v.id), year, creator: publisher, description: clip(v.deck), url: String(v.site_detail_url ?? '') },
      total: Number.isFinite(count) && count > 0 ? count : null,
      seriesEnded: null,
      rssUrl: '',
    }
  })
}

export function parseComicVineIssues(data: Json): Map<number, string> {
  const out = new Map<number, string>()
  for (const i of arr(data.results)) {
    const n = Number(i.issue_number)
    if (Number.isFinite(n) && i.name) out.set(n, String(i.name))
  }
  return out
}

export function parseRawg(data: Json): LookupResult[] {
  return arr(data.results).map((g) => {
    const year = yearOf(g.released)
    const platforms = arr(g.platforms)
      .map((p) => ((p.platform ?? {}) as Json).name)
      .filter(Boolean)
      .slice(0, 3)
      .join(', ')
    return {
      key: `rawg-${g.id}`,
      title: String(g.name ?? ''),
      coverUrl: String(g.background_image ?? ''),
      subtitle: sub(year, platforms),
      meta: { source: 'rawg', sourceId: String(g.id), year, creator: '', description: '', url: g.slug ? `https://rawg.io/games/${g.slug}` : 'https://rawg.io' },
      total: null,
      seriesEnded: null,
      rssUrl: '',
    }
  })
}

export function parseItunes(data: Json): LookupResult[] {
  return arr(data.results).map((p) => {
    const count = Number(p.trackCount)
    return {
      key: `itunes-${p.collectionId}`,
      title: String(p.collectionName ?? p.trackName ?? ''),
      coverUrl: String(p.artworkUrl600 ?? p.artworkUrl100 ?? ''),
      subtitle: sub(String(p.artistName ?? ''), Number.isFinite(count) ? `${count} episodes` : null),
      meta: {
        source: 'itunes',
        sourceId: String(p.collectionId),
        year: yearOf(p.releaseDate),
        creator: String(p.artistName ?? ''),
        description: '',
        url: String(p.collectionViewUrl ?? ''),
      },
      total: Number.isFinite(count) && count > 0 ? count : null,
      seriesEnded: null,
      rssUrl: String(p.feedUrl ?? ''),
    }
  })
}

/** Episode number → title from an RSS feed. Uses <itunes:episode> when present, otherwise oldest = 1. */
export function parseRssEpisodes(xml: string): Map<number, string> {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  const items = Array.from(doc.getElementsByTagName('item'))
  const rows = items.map((it) => {
    const title = it.getElementsByTagName('title')[0]?.textContent?.trim() ?? ''
    const epEl = it.getElementsByTagName('itunes:episode')[0] ?? it.getElementsByTagNameNS('*', 'episode')[0]
    const ep = epEl ? Number(epEl.textContent) : NaN
    const date = Date.parse(it.getElementsByTagName('pubDate')[0]?.textContent ?? '')
    return { title, ep, date }
  })
  const out = new Map<number, string>()
  const numbered = rows.filter((r) => Number.isFinite(r.ep) && r.ep > 0)
  if (numbered.length >= rows.length * 0.8 && numbered.length > 0) {
    for (const r of numbered) if (!out.has(r.ep)) out.set(r.ep, r.title)
    return out
  }
  // No reliable episode numbers: count from the oldest item.
  const ordered = rows.every((r) => Number.isFinite(r.date)) ? [...rows].sort((a, b) => a.date - b.date) : [...rows].reverse()
  ordered.forEach((r, i) => out.set(i + 1, r.title))
  return out
}

// ---------- high-level calls ----------

const openLibrary = async (q: string) =>
  parseOpenLibrary(await api<Json>(`openlibrary/search.json?q=${enc(q)}&limit=10&fields=key,title,author_name,first_publish_year,cover_i`))

/** Run searches side by side; a source that fails just contributes nothing (unless they all fail). */
async function settled(tries: Promise<LookupResult[]>[]): Promise<LookupResult[][]> {
  const res = await Promise.allSettled(tries)
  const ok = res.filter((r): r is PromiseFulfilledResult<LookupResult[]> => r.status === 'fulfilled').map((r) => r.value)
  if (!ok.length && res.length) throw (res[0] as PromiseRejectedResult).reason
  return ok
}

export async function searchMedia(category: Category, query: string): Promise<LookupResult[]> {
  const q = query.trim()
  if (!q) return []
  switch (category) {
    case 'movie':
      return parseTmdbSearch(await api<Json>(`tmdb/search/movie?query=${enc(q)}&include_adult=false`), 'movie').slice(0, 10)
    case 'tv':
      return parseTmdbSearch(await api<Json>(`tmdb/search/tv?query=${enc(q)}&include_adult=false`), 'tv').slice(0, 10)
    case 'book':
      return openLibrary(q)
    case 'comic': {
      const status = await getLookupStatus()
      const tries: Promise<LookupResult[]>[] = []
      if (status?.metron) tries.push(api<Json>(`metron/series?name=${enc(q)}`).then(parseMetronSeries))
      if (status?.comicvine)
        tries.push(
          api<Json>(`comicvine/search?query=${enc(q)}&resources=volume&limit=10&field_list=id,name,start_year,publisher,image,count_of_issues,site_detail_url,deck`).then(
            parseComicVineSearch,
          ),
        )
      const lists = await settled(tries)
      // Top up with Open Library collected editions when the comic databases found little (or aren't set up).
      if (lists.flat().length < 3) lists.push(await openLibrary(q).catch(() => []))
      return mergeResults(lists)
    }
    case 'game': {
      const status = await getLookupStatus()
      const tries: Promise<LookupResult[]>[] = [api<Json>(`steam/storesearch?term=${enc(q)}&l=english&cc=US`).then(parseSteam)]
      if (status?.rawg) tries.push(api<Json>(`rawg/games?search=${enc(q)}&page_size=10`).then(parseRawg))
      return mergeResults(await settled(tries))
    }
    case 'podcast':
      return parseItunes(await api<Json>(`itunes/search?media=podcast&entity=podcast&limit=10&term=${enc(q)}`))
  }
}

/** Second call after picking a result, for details the search list doesn't include (TV seasons/status). */
export async function enrichResult(category: Category, r: LookupResult): Promise<LookupResult> {
  if (r.meta.source === 'metron') {
    const [detail, cover] = await Promise.all([
      api<Json>(`metron/series/${r.meta.sourceId}`).then(parseMetronSeriesDetail).catch(() => null),
      api<Json>(`metron/series/${r.meta.sourceId}/issue_list`).then(parseMetronFirstCover).catch(() => ''),
    ])
    return {
      ...r,
      coverUrl: cover || r.coverUrl,
      seriesEnded: detail?.ended ?? null,
      meta: { ...r.meta, creator: detail?.creator || r.meta.creator, description: detail?.description || r.meta.description },
    }
  }
  if (category !== 'tv') return r
  try {
    const d = parseTmdbTvDetails(await api<Json>(`tmdb/tv/${r.meta.sourceId}`))
    return {
      ...r,
      meta: { ...r.meta, creator: d.creator || r.meta.creator, seasons: d.seasons },
      total: d.seasons[0]?.episodes ?? null,
      seriesEnded: d.ended,
    }
  } catch {
    return r
  }
}

const titleCache = new Map<string, Promise<Map<number, string>>>()

/**
 * Episode/issue titles for a looked-up series. Returns an empty map when unavailable — callers treat titles
 * as a nice-to-have and never block on them.
 */
export function entryTitles(category: Category, meta: MediaMeta | null, opts: { season?: number | null; rssUrl?: string }): Promise<Map<number, string>> {
  let key = ''
  let load: () => Promise<Map<number, string>>
  if (category === 'tv' && meta?.source === 'tmdb') {
    const season = opts.season ?? 1
    key = `tv-${meta.sourceId}-${season}`
    load = async () => parseTmdbSeason(await api<Json>(`tmdb/tv/${meta.sourceId}/season/${season}`))
  } else if (category === 'comic' && meta?.source === 'comicvine') {
    key = `cv-${meta.sourceId}`
    load = async () => {
      const all = new Map<number, string>()
      for (let page = 0; page < 5; page++) {
        const data = await api<Json>(`comicvine/issues?filter=volume:${meta.sourceId}&field_list=issue_number,name&sort=cover_date:asc&limit=100&offset=${page * 100}`)
        parseComicVineIssues(data).forEach((v, k) => all.set(k, v))
        if (arr(data.results).length < 100) break
      }
      return all
    }
  } else if (category === 'podcast' && opts.rssUrl) {
    key = `rss-${opts.rssUrl}`
    load = async () => parseRssEpisodes(await api<string>(`rss?url=${enc(opts.rssUrl!)}`))
  } else return Promise.resolve(new Map())

  if (!titleCache.has(key)) {
    titleCache.set(
      key,
      load().catch(() => {
        titleCache.delete(key)
        return new Map()
      }),
    )
  }
  return titleCache.get(key)!
}
