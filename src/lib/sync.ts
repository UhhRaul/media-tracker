/**
 * Sync engine: keeps this device's library and the cloud copy the same.
 *
 * One run = PULL then PUSH:
 *  1. Pull every server row written since the last one this device saw (`cursor`, by server_seq — server order,
 *     not clocks) and merge it in: newest `updatedAt` per record wins, deletions included (lib/tombstones.ts).
 *  2. Push every local record whose version the server doesn't have yet. The server only accepts a record if
 *     it's newer than its copy (supabase/schema.sql → push_records), so an out-of-date device can't undo anything.
 *
 * "Version the server has" is tracked in `shadow` (record id → updatedAt last seen in sync). That catches every
 * kind of local change: edits, deletes, backup merges, other tabs. A record is dirty when it doesn't match.
 *
 * No React, no Supabase here: the server is the small `Remote` interface (lib/cloud.ts is the real one, the
 * tests use a fake), and the library is the small `Local` interface (store/SyncContext.tsx).
 */
import type { LibraryData, MediaItem, SubEntry } from '../types'
import { normalizeEntry, normalizeItem } from './storage.ts'

export type Table = 'items' | 'entries'
/** Items first, so an episode's show is always there when the episode arrives. */
export const TABLES: Table[] = ['items', 'entries']
type Rec = MediaItem | SubEntry

export interface RemoteRow {
  data: unknown
  seq: number
}

export interface Remote {
  /** Rows of `table` with server_seq > afterSeq, lowest seq first, at most `limit`. */
  pull(table: Table, afterSeq: number, limit: number): Promise<RemoteRow[]>
  /** Upload records (≤ PUSH_BATCH). Older-than-server copies are ignored by the server. */
  push(table: Table, records: Rec[]): Promise<void>
}

export interface Local {
  /** Everything, deleted records included. Must reflect `merge` immediately. */
  get(): LibraryData
  /** Merge records in (newest updatedAt wins per record, deletions included). */
  merge(items: MediaItem[], entries: SubEntry[]): void
}

export interface SyncState {
  /** The account this state belongs to. Signing in as someone else starts fresh. */
  userId: string | null
  cursor: Record<Table, number>
  shadow: Record<Table, Record<string, string>>
  lastSyncedAt: string | null
}

export interface SyncResult {
  state: SyncState
  pulled: number
  pushed: number
}

export const PULL_PAGE = 1000
export const PUSH_BATCH = 500
/**
 * Re-read this many sequence numbers before the cursor each time. Two writes can commit out of order
 * (a lower server_seq landing just after a higher one was read); re-reading a little is harmless because
 * merging the same record twice changes nothing.
 */
export const PULL_OVERLAP = 50

export const emptySyncState = (userId: string | null): SyncState => ({
  userId,
  cursor: { items: 0, entries: 0 },
  shadow: { items: {}, entries: {} },
  lastSyncedAt: null,
})

const listOf = (d: LibraryData, t: Table): Rec[] => (t === 'items' ? d.items : d.entries)
const normalize = (t: Table, raw: unknown): Rec | null => (t === 'items' ? normalizeItem(raw) : normalizeEntry(raw))

/** Local records the server doesn't have yet. */
export function dirtyRecords(d: LibraryData, state: SyncState, t: Table): Rec[] {
  const shadow = state.shadow[t]
  return listOf(d, t).filter((r) => shadow[r.id] !== r.updatedAt)
}

export const dirtyCount = (d: LibraryData, state: SyncState) => TABLES.reduce((n, t) => n + dirtyRecords(d, state, t).length, 0)

export async function syncOnce(local: Local, remote: Remote, prev: SyncState, now: () => string = () => new Date().toISOString()): Promise<SyncResult> {
  const state: SyncState = {
    userId: prev.userId,
    cursor: { ...prev.cursor },
    shadow: { items: { ...prev.shadow.items }, entries: { ...prev.shadow.entries } },
    lastSyncedAt: prev.lastSyncedAt,
  }

  // 1) Pull.
  const pulled: Record<Table, Map<string, Rec>> = { items: new Map(), entries: new Map() }
  for (const t of TABLES) {
    let after = Math.max(0, state.cursor[t] - PULL_OVERLAP)
    let top = state.cursor[t]
    for (;;) {
      const rows = await remote.pull(t, after, PULL_PAGE)
      for (const row of rows) {
        top = Math.max(top, row.seq)
        const rec = normalize(t, row.data)
        if (!rec) continue
        const have = pulled[t].get(rec.id)
        if (!have || rec.updatedAt > have.updatedAt) pulled[t].set(rec.id, rec)
      }
      if (rows.length < PULL_PAGE) break
      after = rows[rows.length - 1].seq
    }
    state.cursor[t] = top
  }
  const pulledItems = [...pulled.items.values()] as MediaItem[]
  const pulledEntries = [...pulled.entries.values()] as SubEntry[]
  if (pulledItems.length || pulledEntries.length) local.merge(pulledItems, pulledEntries)
  // The server has these versions now. If ours is newer, the record stays dirty and gets pushed below.
  for (const t of TABLES) for (const rec of pulled[t].values()) {
    const seen = state.shadow[t][rec.id]
    if (!seen || rec.updatedAt > seen) state.shadow[t][rec.id] = rec.updatedAt
  }

  // 2) Push.
  let pushed = 0
  const data = local.get()
  for (const t of TABLES) {
    const dirty = dirtyRecords(data, state, t)
    for (let i = 0; i < dirty.length; i += PUSH_BATCH) {
      const batch = dirty.slice(i, i + PUSH_BATCH)
      await remote.push(t, batch)
      for (const r of batch) state.shadow[t][r.id] = r.updatedAt
      pushed += batch.length
    }
    // Forget ids that are gone locally (deletion markers purged after TOMBSTONE_DAYS).
    const ids = new Set(listOf(data, t).map((r) => r.id))
    for (const id of Object.keys(state.shadow[t])) if (!ids.has(id)) delete state.shadow[t][id]
  }

  state.lastSyncedAt = now()
  return { state, pulled: pulledItems.length + pulledEntries.length, pushed }
}

// ---- persistence of the sync state (per browser) ------------------------------------------------------------

export const SYNC_STATE_KEY = 'wormhole:sync:v1'

export function loadSyncState(): SyncState {
  try {
    const raw = localStorage.getItem(SYNC_STATE_KEY)
    if (!raw) return emptySyncState(null)
    const s = JSON.parse(raw) as Partial<SyncState>
    const base = emptySyncState(typeof s.userId === 'string' ? s.userId : null)
    for (const t of TABLES) {
      const c = s.cursor?.[t]
      if (typeof c === 'number' && Number.isFinite(c)) base.cursor[t] = c
      const sh = s.shadow?.[t]
      if (sh && typeof sh === 'object') base.shadow[t] = sh as Record<string, string>
    }
    base.lastSyncedAt = typeof s.lastSyncedAt === 'string' ? s.lastSyncedAt : null
    return base
  } catch {
    return emptySyncState(null)
  }
}

export function saveSyncState(s: SyncState) {
  try {
    localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(s))
  } catch {
    // Not fatal: the next run just re-pulls / re-pushes, which is harmless.
  }
}
