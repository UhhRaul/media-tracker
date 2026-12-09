export type Category = 'movie' | 'tv' | 'book' | 'comic' | 'game' | 'podcast'

/** Stored status keys. Movies use planned/completed/dropped only. */
export type Status = 'planned' | 'in_progress' | 'completed' | 'dropped'

/** Gut-feel tier picked before head-to-head comparisons. Each maps to a score band. */
export type Tier = 'great' | 'good' | 'fine' | 'bad'

export type GameUnit = 'Chapter' | 'Level'

/**
 * Progress fields are shared across categories; each category reads the ones it needs:
 * - tv:      season = Current Season, current = Current Episode, total = Total Episodes
 * - book:    current/total = chapters
 * - comic:   current/total = issues
 * - game:    current/total = chapters or levels (see `unit`)
 * - podcast: current = Episodes Listened, total = Total Episodes
 * - movie:   unused
 */
export interface Progress {
  current: number | null
  total: number | null
  season: number | null
  unit: GameUnit
}

/** 'comicvine' and 'rawg' are kept only so older saved data still loads. */
export type MetaSource = 'tmdb' | 'openlibrary' | 'metron' | 'steam' | 'itunes' | 'comicvine' | 'rawg'

/** Details pulled from an online database when the item was looked up. */
export interface MediaMeta {
  source: MetaSource
  sourceId: string
  year: number | null
  /** author / network / publisher / developer / podcast host */
  creator: string
  description: string
  /** page on the source site (for attribution / "view on …") */
  url: string
  /** TV: episodes per season, from TMDB */
  seasons?: { n: number; episodes: number }[]
}

export interface MediaItem {
  id: string
  title: string
  coverUrl: string
  category: Category
  status: Status
  startDate: string | null // YYYY-MM-DD
  completionDate: string | null // YYYY-MM-DD
  notes: string
  /** 0.00–5.00, or null when unranked */
  rating: number | null
  /** true when the score came from a skipped comparison (rough placement, still in the Unranked Queue) */
  provisional: boolean
  tier: Tier | null
  progress: Progress
  /** TV shows & comics only: true once no more episodes/issues are coming. Series join their category leaderboard only when completed AND ended. */
  seriesEnded: boolean
  rssUrl: string
  /** null when entered by hand */
  meta: MediaMeta | null
  createdAt: string // ISO timestamp
  updatedAt: string // ISO timestamp
  /** Set when deleted. The record is kept (hidden) so the deletion can sync to other devices; see lib/tombstones.ts. */
  deletedAt: string | null
}

/**
 * One episode (TV/podcast) or issue (comic).
 * TV/comic entries are ranked head-to-head against siblings of the same parent.
 * Podcast entries are rated directly; the podcast's rating is their average.
 */
export interface SubEntry {
  id: string
  parentId: string
  season: number | null // TV only
  number: number // episode or issue number
  title: string
  rating: number | null
  provisional: boolean
  tier: Tier | null
  date: string | null // YYYY-MM-DD watched/read
  notes: string
  createdAt: string
  updatedAt: string
  /** Set when deleted (kept hidden so the deletion syncs). */
  deletedAt: string | null
}

/** Something to rank. `tier` pre-selects the gut-feel tier (used by bulk/binge ranking) so the tier step is skipped. */
export type RankTarget = { kind: 'item' | 'entry'; id: string; tier?: Tier }

export interface LibraryData {
  version: 1
  items: MediaItem[]
  entries: SubEntry[]
  lastExportedAt: string | null
}

export type View = 'progress' | 'library' | 'rankings' | 'stats' | 'backup'
