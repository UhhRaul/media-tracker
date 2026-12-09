// Tests for syncable deletes (src/lib/tombstones.ts) and their storage round-trip: `npm run test:tombstones`
import assert from 'node:assert/strict'
import { deleteEntry, deleteItem, isLive, liveOnly, mergeLibrary, purgeTombstones, replaceLibrary } from '../src/lib/tombstones.ts'
import type { LibraryData, MediaItem, SubEntry } from '../src/types.ts'

const T0 = '2026-12-01T10:00:00.000Z'
const T1 = '2026-12-02T10:00:00.000Z'
const T2 = '2026-12-03T10:00:00.000Z'
const T3 = '2026-12-04T10:00:00.000Z'

const item = (id: string, updatedAt = T0, deletedAt: string | null = null): MediaItem => ({
  id, title: `Item ${id}`, coverUrl: '', category: 'tv', status: 'in_progress', startDate: null,
  completionDate: null, notes: '', rating: null, provisional: false, tier: null,
  progress: { current: null, total: null, season: null, unit: 'Level' }, seriesEnded: false, rssUrl: '', meta: null,
  createdAt: T0, updatedAt, deletedAt,
})
const entry = (id: string, parentId: string, updatedAt = T0, deletedAt: string | null = null): SubEntry => ({
  id, parentId, season: 1, number: 1, title: '', rating: null, provisional: false, tier: null,
  date: null, notes: '', createdAt: T0, updatedAt, deletedAt,
})
const lib = (items: MediaItem[], entries: SubEntry[] = []): LibraryData => ({ version: 1, items, entries, lastExportedAt: null })
const ids = (l: { id: string }[]) => l.map((r) => r.id).sort().join(',')

// 1) Deleting an item marks it and its episodes; nothing is removed; views see neither.
{
  const d = deleteItem(lib([item('a'), item('b')], [entry('e1', 'a'), entry('e2', 'b')]), 'a', T1)
  assert.equal(d.items.length, 2)
  assert.equal(d.entries.length, 2)
  const a = d.items.find((i) => i.id === 'a')!
  assert.equal(a.deletedAt, T1)
  assert.equal(a.updatedAt, T1, 'delete must bump updatedAt so it wins the merge')
  assert.equal(d.entries.find((e) => e.id === 'e1')!.deletedAt, T1)
  assert.equal(ids(liveOnly(d.items)), 'b')
  assert.equal(ids(liveOnly(d.entries)), 'e2')
}

// 2) Deleting again keeps the first deletion time; liveOnly returns the same array when nothing is deleted.
{
  const once = deleteItem(lib([item('a')]), 'a', T1)
  const twice = deleteItem(once, 'a', T2)
  assert.equal(twice.items[0].deletedAt, T1)
  const list = [item('x')]
  assert.equal(liveOnly(list), list)
}

// 3) deleteEntry touches only that episode.
{
  const d = deleteEntry(lib([item('a')], [entry('e1', 'a'), entry('e2', 'a')]), 'e1', T1)
  assert.equal(ids(liveOnly(d.entries)), 'e2')
  assert.ok(isLive(d.items[0]))
}

// 4) THE sync case: an older copy (backup / other device) can't bring a deleted item back...
{
  const here = deleteItem(lib([item('a', T0)], [entry('e1', 'a', T0)]), 'a', T2)
  const r = mergeLibrary(here, [item('a', T1)], [entry('e1', 'a', T1)])
  assert.equal(liveOnly(r.data.items).length, 0, 'deleted item came back from an older copy')
  assert.equal(liveOnly(r.data.entries).length, 0)
  assert.equal(r.added, 0)
  assert.equal(r.updated, 0)
}
// ...but an edit made after the deletion does win (newest edit wins, both ways).
{
  const here = deleteItem(lib([item('a', T0)]), 'a', T1)
  const r = mergeLibrary(here, [item('a', T2)], [])
  assert.equal(liveOnly(r.data.items).length, 1)
  assert.equal(r.updated, 1)
}
// ...and a deletion from elsewhere that is newer removes it here.
{
  const r = mergeLibrary(lib([item('a', T1)]), [item('a', T2, T2)], [])
  assert.equal(liveOnly(r.data.items).length, 0)
  assert.equal(r.added + r.updated, 0, 'a deletion is not counted as added/updated')
}

// 5) Merge: new items are added, older copies ignored, orphan episodes dropped.
{
  const r = mergeLibrary(lib([item('a', T2)]), [item('a', T1), item('b', T1)], [entry('e1', 'b'), entry('orphan', 'zzz')])
  assert.equal(ids(r.data.items), 'a,b')
  assert.equal(r.data.items.find((i) => i.id === 'a')!.updatedAt, T2)
  assert.equal(r.added, 1)
  assert.equal(r.entriesAdded, 1)
  assert.equal(ids(r.data.entries), 'e1')
}

// 6) Replace: everything not in the new set is marked deleted (so "Clear" and "Replace" sync too).
{
  const d = replaceLibrary(lib([item('a'), item('b')], [entry('e1', 'a')]), [item('b'), item('c')], [], T3)
  assert.equal(ids(liveOnly(d.items)), 'b,c')
  assert.equal(d.items.find((i) => i.id === 'a')!.deletedAt, T3)
  assert.equal(d.entries[0].deletedAt, T3)
  const cleared = replaceLibrary(d, [], [], T3)
  assert.equal(liveOnly(cleared.items).length, 0)
  assert.ok(cleared.items.length > 0, 'clear keeps the markers')
}
// Replace with a set that contains a previously deleted id brings it back with a fresh stamp.
{
  const d = replaceLibrary(lib([item('a', T0, T1)]), [item('a', T0, T1)], [], T3)
  assert.ok(isLive(d.items[0]))
  assert.equal(d.items[0].updatedAt, T3)
}

// 7) Purge forgets only markers older than the window.
{
  const now = Date.parse('2027-06-01T00:00:00.000Z')
  const d = lib([item('old', T0, T0), item('recent', T0, '2027-05-20T00:00:00.000Z'), item('live')])
  const p = purgeTombstones(d, now, 90)
  assert.equal(ids(p.items), 'live,recent')
  const nothing = lib([item('live')])
  assert.equal(purgeTombstones(nothing, now), nothing)
}


console.log('tombstone tests passed ✔')
