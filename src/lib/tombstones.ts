/**
 * Deletes that can sync.
 *
 * Deleting a record doesn't remove it: it gets `deletedAt` (and a fresh `updatedAt`) and is hidden everywhere.
 * That way "newest edit wins" also covers deletions: a device that still has the old copy sees a newer,
 * deleted version and drops it, instead of bringing the item back.
 *
 * The store (store/LibraryContext.tsx) keeps everything in LibraryData and hands views only live records,
 * so views never see a deleted record. Pure functions, no React, so the sync engine can reuse them.
 */
import type { LibraryData, MediaItem, SubEntry } from '../types'

/** Deletion markers older than this are removed for good. Sync must run within this window on every device. */
export const TOMBSTONE_DAYS = 90

type Rec = { id: string; updatedAt: string; deletedAt: string | null }

export const isLive = (r: { deletedAt: string | null }) => r.deletedAt == null

/** Live records only (same array back when nothing is deleted, so React memoization still works). */
export function liveOnly<T extends Rec>(list: T[]): T[] {
  return list.some((r) => r.deletedAt != null) ? list.filter(isLive) : list
}

const tomb = <T extends Rec>(r: T, at: string): T => (r.deletedAt ? r : { ...r, deletedAt: at, updatedAt: at })

/** Delete an item and all of its episodes/issues. */
export function deleteItem(d: LibraryData, id: string, at: string): LibraryData {
  return {
    ...d,
    items: d.items.map((i) => (i.id === id ? tomb(i, at) : i)),
    entries: d.entries.map((e) => (e.parentId === id ? tomb(e, at) : e)),
  }
}

export function deleteEntry(d: LibraryData, id: string, at: string): LibraryData {
  return { ...d, entries: d.entries.map((e) => (e.id === id ? tomb(e, at) : e)) }
}

/**
 * Make the library exactly `items` + `entries` (restore-and-replace, "Clear library", loading sample data).
 * Everything live that isn't in the new set is marked deleted, so the replacement also syncs.
 */
export function replaceLibrary(d: LibraryData, items: MediaItem[], entries: SubEntry[], at: string): LibraryData {
  const itemIds = new Set(items.map((i) => i.id))
  const entryIds = new Set(entries.map((e) => e.id))
  const fresh = <T extends Rec>(r: T): T => (r.deletedAt ? { ...r, deletedAt: null, updatedAt: at } : r)
  return {
    ...d,
    items: [...d.items.filter((i) => !itemIds.has(i.id)).map((i) => tomb(i, at)), ...items.map(fresh)],
    entries: [...d.entries.filter((e) => !entryIds.has(e.id)).map((e) => tomb(e, at)), ...entries.map(fresh)],
  }
}

/** Per-record "newest `updatedAt` wins", deletions included. */
export function mergeRecords<T extends Rec>(current: T[], incoming: T[]): { list: T[]; added: number; updated: number } {
  const map = new Map(current.map((r) => [r.id, r]))
  let added = 0
  let updated = 0
  for (const inc of incoming) {
    const have = map.get(inc.id)
    if (!have) {
      map.set(inc.id, inc)
      if (isLive(inc)) added++
    } else if (inc.updatedAt > have.updatedAt) {
      map.set(inc.id, inc)
      if (isLive(inc)) updated++
    }
  }
  return { list: [...map.values()], added, updated }
}

/**
 * Merge another copy of the library (a backup file now, the cloud later) into this one.
 * Compares against deleted records too, so a backup can't bring back something deleted after it was made.
 * Entries whose item isn't here (live or deleted) are dropped.
 */
export function mergeLibrary(d: LibraryData, items: MediaItem[], entries: SubEntry[]) {
  const i = mergeRecords(d.items, items)
  const ids = new Set(i.list.map((x) => x.id))
  const e = mergeRecords(d.entries, entries.filter((x) => ids.has(x.parentId)))
  return {
    data: { ...d, items: i.list, entries: e.list },
    added: i.added,
    updated: i.updated,
    entriesAdded: e.added,
  }
}

/** Forget deletion markers older than TOMBSTONE_DAYS. */
export function purgeTombstones(d: LibraryData, nowMs: number, days = TOMBSTONE_DAYS): LibraryData {
  const cutoff = nowMs - days * 86_400_000
  const keep = (r: Rec) => r.deletedAt == null || Date.parse(r.deletedAt) >= cutoff
  if (d.items.every(keep) && d.entries.every(keep)) return d
  return { ...d, items: d.items.filter(keep), entries: d.entries.filter(keep) }
}
