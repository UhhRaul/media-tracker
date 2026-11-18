import type { MediaItem, RankTarget, SubEntry, Tier } from '../types'
import { CATEGORY_MAP, entryLabel, entryNoun, itemNoun } from '../lib/categories'
import { itemPool, isSeriesCategory, type Rankable } from '../lib/ranking'

export type RankableRow = Rankable & { tier: Tier | null }

/** Everything the ranking UI needs about one target: what to show and what to compare against. */
export interface Resolved {
  target: RankTarget
  self: RankableRow
  /** cover to show for any member of the pool */
  coverFor: (id: string) => MediaItem
  title: string
  subtitle: string
  /** pool members (titles are display labels); includes self */
  pool: RankableRow[]
  /** "TV Shows" or "episodes of Severance" */
  poolLabel: string
  /** "movie", "episode", "issue"… */
  noun: string
  /** extra context on the tier screen, e.g. the episode average */
  hint: string | null
}

interface Lib {
  items: MediaItem[]
  entries: SubEntry[]
}

export function episodeAverage(entries: SubEntry[]): { avg: number; count: number } | null {
  const scored = entries.filter((e) => e.rating != null)
  if (!scored.length) return null
  return { avg: scored.reduce((s, e) => s + e.rating!, 0) / scored.length, count: scored.length }
}

export function resolveTarget(lib: Lib, target: RankTarget): Resolved | null {
  if (target.kind === 'item') {
    const item = lib.items.find((i) => i.id === target.id)
    if (!item) return null
    const cfg = CATEGORY_MAP[item.category]
    const byId = new Map(lib.items.map((i) => [i.id, i]))
    let hint: string | null = null
    if (isSeriesCategory(item.category)) {
      const ep = episodeAverage(lib.entries.filter((e) => e.parentId === item.id))
      if (ep) hint = `Your ${ep.count} ranked ${entryNoun(item.category)}${ep.count === 1 ? '' : 's'} average ★ ${ep.avg.toFixed(2)}`
    }
    const pool = itemPool(lib.items, item)
    return {
      target,
      self: item,
      coverFor: (id) => byId.get(id) ?? item,
      title: item.title,
      subtitle: cfg.label,
      pool: pool.some((p) => p.id === item.id) ? pool : [...pool, item],
      poolLabel: cfg.plural,
      noun: itemNoun(item.category),
      hint,
    }
  }
  const entry = lib.entries.find((e) => e.id === target.id)
  if (!entry) return null
  const parent = lib.items.find((i) => i.id === entry.parentId)
  if (!parent) return null
  const rows: RankableRow[] = lib.entries
    .filter((e) => e.parentId === parent.id)
    .map((e) => ({ id: e.id, title: entryLabel(e, parent.category), rating: e.rating, provisional: e.provisional, updatedAt: e.updatedAt, tier: e.tier }))
  const self = rows.find((r) => r.id === entry.id)!
  const noun = entryNoun(parent.category)
  return {
    target,
    self,
    coverFor: () => parent,
    title: self.title,
    subtitle: parent.title,
    pool: rows,
    poolLabel: `${noun}s of ${parent.title}`,
    noun,
    hint: null,
  }
}
