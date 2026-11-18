import type { MediaItem, Tier } from '../types'

/** Anything that can be ranked: media items, or episodes/issues within one series. */
export interface Rankable {
  id: string
  title: string
  rating: number | null
  provisional: boolean
  updatedAt: string
}

/**
 * Beli-style ranking engine (pure functions, no React).
 *
 * 1. User picks a gut-feel tier → it maps to a score band.
 * 2. The new item is binary-searched against the other scored members of its POOL whose scores
 *    fall inside that band (sorted best → worst). The caller supplies the pool:
 *    - media items: same category, and for TV/comics only series that are completed AND ended
 *    - episodes/issues: siblings in the same parent series
 * 3. Once its slot is found, its score = midpoint of the neighbor above and below
 *    (band edges stand in when there is no neighbor). If two neighbors are too close to fit
 *    a 2-decimal score between them, every item in the band is re-spaced evenly (order kept).
 */

export interface Band {
  min: number
  /** exclusive except for "great", whose top is 5.00 inclusive */
  max: number
  seed: number
}

export const BANDS: Record<Tier, Band> = {
  great: { min: 4, max: 5, seed: 4.5 },
  good: { min: 3, max: 4, seed: 3.5 },
  fine: { min: 2, max: 3, seed: 2.5 },
  bad: { min: 0, max: 2, seed: 1.5 },
}

export const round2 = (n: number) => Math.round(n * 100) / 100

export function tierForScore(score: number): Tier {
  if (score >= 4) return 'great'
  if (score >= 3) return 'good'
  if (score >= 2) return 'fine'
  return 'bad'
}

export function inBand(score: number, tier: Tier): boolean {
  const b = BANDS[tier]
  return score >= b.min && (tier === 'great' ? score <= b.max : score < b.max)
}

/** Scored pool members in the band, excluding the target, best first. */
export function candidatesFor<T extends Rankable>(pool: T[], targetId: string, tier: Tier): T[] {
  return pool
    .filter((i) => i.id !== targetId && i.rating != null && inBand(i.rating, tier))
    .sort((a, b) => b.rating! - a.rating! || a.title.localeCompare(b.title))
}

export interface SearchState<T extends Rankable = Rankable> {
  /** candidate list, best first */
  list: T[]
  /** insertion window [lo, hi] — the final slot is lo once lo === hi */
  lo: number
  hi: number
  /** index of a provisional item to compare against first (feeds the unranked pool) */
  firstPivot: number | null
  comparisons: number
}

export function startSearch<T extends Rankable>(pool: T[], targetId: string, tier: Tier): SearchState<T> {
  const list = candidatesFor(pool, targetId, tier)
  // Compare against the most recently touched provisional item first, if one is in this band.
  let firstPivot: number | null = null
  let newest = ''
  list.forEach((it, idx) => {
    if (it.provisional && it.updatedAt > newest) {
      newest = it.updatedAt
      firstPivot = idx
    }
  })
  return { list, lo: 0, hi: list.length, firstPivot, comparisons: 0 }
}

export const isDone = (s: SearchState) => s.lo >= s.hi

/** Index of the item to compare against next (median of the remaining window). */
export function pivotIndex(s: SearchState): number {
  if (s.comparisons === 0 && s.firstPivot != null) return s.firstPivot
  return Math.floor((s.lo + s.hi) / 2)
}

/** Record an answer: did the user enjoy the NEW item more than the pivot? */
export function answer<T extends Rankable>(s: SearchState<T>, newIsBetter: boolean): SearchState<T> {
  const mid = pivotIndex(s)
  return newIsBetter
    ? { ...s, hi: mid, comparisons: s.comparisons + 1 }
    : { ...s, lo: mid + 1, comparisons: s.comparisons + 1 }
}

/** Upper (exclusive) score ceiling for a band. */
function ceiling(tier: Tier) {
  return tier === 'great' ? 5 : BANDS[tier].max - 0.01
}

export interface Placement {
  score: number
  /** other items whose scores had to shift to make room (id → new score) */
  rebalanced: Map<string, number>
}

/**
 * Score for inserting at `slot` in `list` (best first).
 * Top of band uses the band ceiling, bottom uses the band floor.
 */
export function placeAt(list: Rankable[], slot: number, tier: Tier): Placement {
  const band = BANDS[tier]
  if (list.length === 0) return { score: band.seed, rebalanced: new Map() }
  const upper = slot > 0 ? list[slot - 1].rating! : ceiling(tier)
  const lower = slot < list.length ? list[slot].rating! : band.min
  const score = round2((upper + lower) / 2)
  const hasNeighborAbove = slot > 0
  const hasNeighborBelow = slot < list.length
  const fits =
    (hasNeighborAbove ? score < upper : score <= upper) && (hasNeighborBelow ? score > lower : score >= lower)
  if (fits) return { score, rebalanced: new Map() }
  return respace(list, slot, tier)
}

/** Evenly re-space every item in the band (plus the new one at `slot`), preserving order. */
export function respace(list: Rankable[], slot: number, tier: Tier): Placement {
  const band = BANDS[tier]
  const top = ceiling(tier)
  const n = list.length + 1
  const step = (top - band.min) / (n + 1)
  const rebalanced = new Map<string, number>()
  let score = band.seed
  for (let i = 0; i < n; i++) {
    const s = round2(top - step * (i + 1))
    if (i === slot) score = s
    else {
      const item = list[i < slot ? i : i - 1]
      rebalanced.set(item.id, s)
    }
  }
  return { score, rebalanced }
}

/** Final placement once the search window has collapsed. */
export function finish(s: SearchState, tier: Tier): Placement {
  return placeAt(s.list, s.lo, tier)
}

/** "Skip for now": drop it at the middle of whatever window is left (median vicinity of the band). */
export function skipPlacement(s: SearchState, tier: Tier): Placement {
  return placeAt(s.list, Math.floor((s.lo + s.hi) / 2), tier)
}

/** "Too tough / Tie": share the pivot's score. */
export function tiePlacement(s: SearchState): Placement {
  return { score: s.list[pivotIndex(s)].rating!, rebalanced: new Map() }
}

export function clampScore(n: number): number {
  if (Number.isNaN(n)) return 0
  return round2(Math.min(5, Math.max(0, n)))
}

/** Series categories rank episodes/issues internally and join the category pool only once ended. */
export const isSeriesCategory = (c: MediaItem['category']) => c === 'tv' || c === 'comic'

/** Truly finished: completed, and for TV/comics the series has also ended. Drives Stats & Timeline. */
export function isFinished(i: MediaItem): boolean {
  return i.status === 'completed' && (!isSeriesCategory(i.category) || i.seriesEnded)
}

/**
 * Joins the head-to-head comparison pool for its category (and the Unranked Queue).
 * Podcasts never do: their score is the average of their directly-rated episodes.
 */
export function poolEligible(i: MediaItem): boolean {
  return i.category !== 'podcast' && isFinished(i)
}

/** Appears on its category leaderboard. */
export function onLeaderboard(i: MediaItem): boolean {
  return i.rating != null && (i.category === 'podcast' || poolEligible(i))
}

/** Categories whose items hold episode/issue sub-entries. */
export const hasEntries = (c: MediaItem['category']) => c === 'tv' || c === 'comic' || c === 'podcast'

/** The comparison pool for a media item: leaderboard-eligible items in its category. */
export function itemPool(items: MediaItem[], target: MediaItem): MediaItem[] {
  return items.filter((i) => i.category === target.category && poolEligible(i))
}

/** Finished items still waiting for a proper ranking (unscored or provisional). */
export function unrankedQueue(items: MediaItem[]): MediaItem[] {
  return items
    .filter((i) => poolEligible(i) && (i.rating == null || i.provisional))
    .sort((a, b) => (b.completionDate ?? '').localeCompare(a.completionDate ?? '') || b.updatedAt.localeCompare(a.updatedAt))
}
