import type { MediaItem, SubEntry } from '../types'
import { newId, todayISO } from './storage'
import { round2, tierForScore } from './ranking'

export function makeEntry(parent: MediaItem, season: number | null, number: number, title = ''): SubEntry {
  const now = new Date().toISOString()
  return {
    id: newId(),
    parentId: parent.id,
    season: parent.category === 'tv' ? season ?? 1 : null,
    number,
    title,
    rating: null,
    provisional: false,
    tier: null,
    date: todayISO(),
    notes: '',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }
}

export function findEntry(entries: SubEntry[], parent: MediaItem, season: number | null, number: number) {
  const s = parent.category === 'tv' ? season ?? 1 : null
  return entries.find((e) => e.parentId === parent.id && e.number === number && (parent.category !== 'tv' || (e.season ?? 1) === s))
}

/**
 * Progress after logging episode/issue `number` (in `season` for TV).
 * Moves progress forward only, grows the total for ongoing series, and flips a "caught up"
 * series back to in progress when a new episode is logged.
 */
export function progressAfterLogging(parent: MediaItem, season: number | null, number: number): MediaItem {
  const p = parent.progress
  const curSeason = p.season ?? 1
  const s = season ?? 1
  let next = { ...p }
  if (parent.category === 'tv' && s > curSeason) {
    // New season: use its episode count when the show was looked up.
    const known = parent.meta?.seasons?.find((x) => x.n === s)?.episodes
    next = { ...next, season: s, current: number, total: known ?? next.total }
  }
  else if (parent.category !== 'tv' || s === curSeason) next = { ...next, current: Math.max(p.current ?? 0, number) }
  if (!parent.seriesEnded && next.total != null && (next.current ?? 0) > next.total) next.total = next.current
  const caughtUp = parent.status === 'completed' && !parent.seriesEnded
  return {
    ...parent,
    progress: next,
    status: caughtUp || parent.status === 'planned' ? 'in_progress' : parent.status,
    startDate: parent.startDate ?? todayISO(),
  }
}

/** Sort entries in watch/read order. */
export function byEpisodeOrder(a: SubEntry, b: SubEntry) {
  return (a.season ?? 0) - (b.season ?? 0) || a.number - b.number
}

/**
 * Podcasts are scored by the average of their directly-rated episodes.
 * Returns the items array with every podcast's rating brought in line (same array if nothing changed).
 */
export function syncPodcastRatings(items: MediaItem[], entries: SubEntry[]): MediaItem[] {
  const sums = new Map<string, { total: number; n: number }>()
  for (const e of entries) {
    if (e.rating == null) continue
    const s = sums.get(e.parentId) ?? { total: 0, n: 0 }
    s.total += e.rating
    s.n++
    sums.set(e.parentId, s)
  }
  let changed = false
  const next = items.map((i) => {
    if (i.category !== 'podcast') return i
    const s = sums.get(i.id)
    const rating = s ? round2(s.total / s.n) : null
    if (rating === i.rating && !i.provisional) return i
    changed = true
    return { ...i, rating, provisional: false, tier: rating != null ? tierForScore(rating) : null }
  })
  return changed ? next : items
}
