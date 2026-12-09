// Sync engine tests with a fake server and two simulated devices: `npm run test:sync`
// The fake follows the same rules as supabase/schema.sql: newest updatedAt wins on push, every write gets a
// fresh server_seq, pull returns rows after a seq.
import assert from 'node:assert/strict'
import { PULL_PAGE, PUSH_BATCH, emptySyncState, dirtyCount, syncOnce, type Local, type Remote, type SyncState, type Table } from '../src/lib/sync.ts'
import { deleteItem, liveOnly, mergeLibrary } from '../src/lib/tombstones.ts'
import type { LibraryData, MediaItem, SubEntry } from '../src/types.ts'

// ---- fake server -----------------------------------------------------------------------------------------------
class FakeServer implements Remote {
  seq = 0
  rows: Record<Table, Map<string, { data: MediaItem | SubEntry; seq: number }>> = { items: new Map(), entries: new Map() }
  pushes = 0
  async pull(t: Table, after: number, limit: number) {
    return [...this.rows[t].values()]
      .filter((r) => r.seq > after)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, limit)
      .map((r) => ({ data: JSON.parse(JSON.stringify(r.data)), seq: r.seq }))
  }
  async push(t: Table, records: (MediaItem | SubEntry)[]) {
    assert.ok(records.length <= PUSH_BATCH, 'batch too big')
    this.pushes++
    for (const r of records) {
      const have = this.rows[t].get(r.id)
      if (have && !(have.data.updatedAt < r.updatedAt)) continue // older or same: ignored
      this.rows[t].set(r.id, { data: JSON.parse(JSON.stringify(r)), seq: ++this.seq })
    }
  }
}

// ---- fake device -----------------------------------------------------------------------------------------------
class Device implements Local {
  data: LibraryData = { version: 1, items: [], entries: [], lastExportedAt: null }
  state: SyncState = emptySyncState('user-1')
  get() {
    return this.data
  }
  merge(items: MediaItem[], entries: SubEntry[]) {
    this.data = mergeLibrary(this.data, items, entries).data
  }
  async sync(server: Remote) {
    const r = await syncOnce(this, server, this.state, () => clock.next())
    this.state = r.state
    return r
  }
  live() {
    return liveOnly(this.data.items).map((i) => i.title).sort().join(',')
  }
}

// A shared fake clock so "later" is well defined (each call is one second later).
const clock = (() => {
  let t = Date.parse('2026-12-08T10:00:00.000Z')
  return { next: () => new Date((t += 1000)).toISOString() }
})()

let n = 0
const item = (title: string, at = clock.next()): MediaItem => ({
  id: `id-${n++}`, title, coverUrl: '', category: 'tv', status: 'in_progress', startDate: null,
  completionDate: null, notes: '', rating: null, provisional: false, tier: null,
  progress: { current: null, total: null, season: null, unit: 'Level' }, seriesEnded: false, rssUrl: '', meta: null,
  createdAt: at, updatedAt: at, deletedAt: null,
})
const entry = (parentId: string, number: number, at = clock.next()): SubEntry => ({
  id: `e-${n++}`, parentId, season: 1, number, title: '', rating: null, provisional: false, tier: null,
  date: null, notes: '', createdAt: at, updatedAt: at, deletedAt: null,
})
const edit = <T extends MediaItem | SubEntry>(d: Device, kind: 'items' | 'entries', id: string, patch: Partial<T>) => {
  const at = clock.next()
  const list = d.data[kind] as T[]
  ;(d.data as unknown as Record<string, T[]>)[kind] = list.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: at } : r))
}

// 1) Phone adds two items, PC syncs and gets them; nothing left dirty.
const server = new FakeServer()
const phone = new Device()
const pc = new Device()
{
  const a = item('Severance')
  const b = item('Dune')
  phone.data.items.push(a, b)
  phone.data.entries.push(entry(a.id, 1), entry(a.id, 2))
  const r1 = await phone.sync(server)
  assert.equal(r1.pushed, 4)
  assert.equal(dirtyCount(phone.data, phone.state), 0)
  const r2 = await pc.sync(server)
  assert.equal(r2.pulled, 4)
  assert.equal(r2.pushed, 0, 'what was just pulled must not be pushed back')
  assert.equal(pc.live(), 'Dune,Severance')
  assert.equal(liveOnly(pc.data.entries).length, 2)
}

// 2) An idle sync moves nothing.
{
  const r = await pc.sync(server)
  assert.equal(r.pushed, 0)
  const before = server.pushes
  await phone.sync(server)
  assert.equal(server.pushes, before, 'no push calls when nothing changed')
}

// 3) Delete on the PC reaches the phone (the item AND its episodes), and the phone can't resurrect it.
{
  const sev = pc.data.items.find((i) => i.title === 'Severance')!
  pc.data = deleteItem(pc.data, sev.id, clock.next())
  await pc.sync(server)
  await phone.sync(server)
  assert.equal(phone.live(), 'Dune')
  assert.equal(liveOnly(phone.data.entries).length, 0)
  await phone.sync(server)
  await pc.sync(server)
  assert.equal(pc.live(), 'Dune', 'deleted item came back')
}

// 4) Both devices edit the same item while offline: the later edit wins everywhere.
{
  const dune = phone.data.items.find((i) => i.title === 'Dune')!
  edit<MediaItem>(phone, 'items', dune.id, { notes: 'phone note' })
  edit<MediaItem>(pc, 'items', dune.id, { notes: 'pc note (later)' })
  await phone.sync(server)
  await pc.sync(server)
  await phone.sync(server)
  assert.equal(phone.data.items.find((i) => i.id === dune.id)!.notes, 'pc note (later)')
  assert.equal(pc.data.items.find((i) => i.id === dune.id)!.notes, 'pc note (later)')
  assert.equal(dirtyCount(phone.data, phone.state), 0)
  assert.equal(dirtyCount(pc.data, pc.state), 0)
}
// ...and in the other order (later edit syncs first) the earlier one still loses.
{
  const dune = phone.data.items.find((i) => i.title === 'Dune')!
  edit<MediaItem>(pc, 'items', dune.id, { notes: 'pc first' })
  edit<MediaItem>(phone, 'items', dune.id, { notes: 'phone second (later)' })
  await phone.sync(server)
  await pc.sync(server)
  assert.equal(pc.data.items.find((i) => i.id === dune.id)!.notes, 'phone second (later)')
  await phone.sync(server)
  assert.equal(phone.data.items.find((i) => i.id === dune.id)!.notes, 'phone second (later)')
}

// 5) A brand-new device that already has its own library merges it in (first sign-in never wipes anything).
{
  const tv = new Device()
  tv.data.items.push(item('Only on the laptop'))
  await tv.sync(server)
  assert.equal(tv.live(), 'Dune,Only on the laptop')
  await phone.sync(server)
  assert.equal(phone.live(), 'Dune,Only on the laptop')
}

// 6) Big libraries page correctly: more than one pull page and several push batches.
{
  const big = new Device()
  const many = Array.from({ length: PULL_PAGE + 250 }, (_, i) => item(`Bulk ${i}`))
  big.data.items.push(...many)
  const r = await big.sync(server)
  assert.equal(r.pushed, many.length, 'only its own items are pushed, not the ones it just pulled')
  assert.ok(server.pushes >= 3, 'pushed in several batches')
  const fresh = new Device()
  const r2 = await fresh.sync(server)
  assert.equal(liveOnly(fresh.data.items).length, many.length + 2, 'pulled across several pages')
  assert.ok(r2.pulled > PULL_PAGE)
}

// 7) Out-of-order commits: a row that lands with a seq just below the cursor is still picked up (overlap).
{
  const late = item('Late writer')
  // Simulate another device's write that got a lower sequence number but committed after we read past it.
  server.rows.items.set(late.id, { data: late, seq: server.seq - 5 })
  await phone.sync(server)
  assert.ok(phone.live().includes('Late writer'))
}

console.log('sync tests passed ✔')
