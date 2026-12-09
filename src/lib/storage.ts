import type { Category, GameUnit, LibraryData, MediaItem, MediaMeta, MetaSource, Status, SubEntry, Tier } from '../types'
import { clampScore, tierForScore } from './ranking.ts'

export const STORAGE_KEY = 'media-tracker:v1'

const CATS: Category[] = ['movie', 'tv', 'book', 'comic', 'game', 'podcast']
const STATUSES: Status[] = ['planned', 'in_progress', 'completed', 'dropped']
const TIERS: Tier[] = ['great', 'good', 'fine', 'bad']

export const emptyLibrary = (): LibraryData => ({ version: 1, items: [], entries: [], lastExportedAt: null })

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown) => (typeof v === 'string' ? v : '')
/** An ISO timestamp, or null. */
const stamp = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null)
const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

const SOURCES: MetaSource[] = ['tmdb', 'openlibrary', 'metron', 'steam', 'itunes', 'comicvine', 'rawg']

export function normalizeMeta(v: unknown): MediaMeta | null {
  if (!v || typeof v !== 'object') return null
  const m = v as Record<string, unknown>
  if (!SOURCES.includes(m.source as MetaSource)) return null
  const seasons = Array.isArray(m.seasons)
    ? (m.seasons as unknown[])
        .map((x) => (x && typeof x === 'object' ? { n: num((x as Record<string, unknown>).n), episodes: num((x as Record<string, unknown>).episodes) } : null))
        .filter((x): x is { n: number; episodes: number } => !!x && x.n != null && x.episodes != null)
    : undefined
  return {
    source: m.source as MetaSource,
    sourceId: str(m.sourceId) || String(m.sourceId ?? ''),
    year: num(m.year),
    creator: str(m.creator),
    description: str(m.description),
    url: str(m.url),
    ...(seasons && seasons.length ? { seasons } : {}),
  }
}

/** Coerce anything item-shaped into a valid MediaItem (used on load and on import). Returns null if unusable. */
export function normalizeItem(raw: unknown): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const title = str(r.title).trim()
  const category = r.category as Category
  if (!title || !CATS.includes(category)) return null
  let status = STATUSES.includes(r.status as Status) ? (r.status as Status) : 'planned'
  if (category === 'movie' && status === 'in_progress') status = 'planned'
  const ratingRaw = num(r.rating)
  const rating = ratingRaw == null ? null : clampScore(ratingRaw)
  const p = (r.progress && typeof r.progress === 'object' ? r.progress : {}) as Record<string, unknown>
  const now = new Date().toISOString()
  return {
    id: str(r.id) || newId(),
    title,
    coverUrl: str(r.coverUrl).trim(),
    category,
    status,
    startDate: date(r.startDate),
    completionDate: date(r.completionDate),
    notes: str(r.notes),
    rating,
    provisional: rating != null && r.provisional === true,
    tier: TIERS.includes(r.tier as Tier) ? (r.tier as Tier) : rating != null ? tierForScore(rating) : null,
    progress: {
      current: num(p.current),
      total: num(p.total),
      season: num(p.season),
      unit: (p.unit === 'Chapter' ? 'Chapter' : 'Level') as GameUnit,
    },
    seriesEnded: r.seriesEnded === true,
    rssUrl: str(r.rssUrl).trim(),
    meta: normalizeMeta(r.meta),
    createdAt: str(r.createdAt) || now,
    updatedAt: str(r.updatedAt) || now,
    deletedAt: stamp(r.deletedAt),
  }
}

/** Coerce an episode/issue record. Returns null if unusable. */
export function normalizeEntry(raw: unknown): SubEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const parentId = str(r.parentId)
  const number = num(r.number)
  if (!parentId || number == null) return null
  const ratingRaw = num(r.rating)
  const rating = ratingRaw == null ? null : clampScore(ratingRaw)
  const now = new Date().toISOString()
  return {
    id: str(r.id) || newId(),
    parentId,
    season: num(r.season),
    number,
    title: str(r.title).trim(),
    rating,
    provisional: rating != null && r.provisional === true,
    tier: TIERS.includes(r.tier as Tier) ? (r.tier as Tier) : rating != null ? tierForScore(rating) : null,
    date: date(r.date),
    notes: str(r.notes),
    createdAt: str(r.createdAt) || now,
    updatedAt: str(r.updatedAt) || now,
    deletedAt: stamp(r.deletedAt),
  }
}

/** Normalize items + entries together, dropping entries whose parent no longer exists. */
export function normalizeAll(rawItems: unknown[], rawEntries: unknown[]) {
  const items = rawItems.map(normalizeItem).filter((i): i is MediaItem => !!i)
  const ids = new Set(items.map((i) => i.id))
  const entries = rawEntries.map(normalizeEntry).filter((e): e is SubEntry => !!e && ids.has(e.parentId))
  return { items, entries }
}

export function loadLibrary(): LibraryData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyLibrary()
    const parsed = JSON.parse(raw) as Partial<LibraryData>
    const { items, entries } = normalizeAll(Array.isArray(parsed.items) ? parsed.items : [], Array.isArray(parsed.entries) ? parsed.entries : [])
    return {
      version: 1,
      items,
      entries,
      lastExportedAt: typeof parsed.lastExportedAt === 'string' ? parsed.lastExportedAt : null,
    }
  } catch {
    return emptyLibrary()
  }
}

/** Returns false if the browser refused the write (private mode, quota, sandbox). */
export function saveLibrary(data: LibraryData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
