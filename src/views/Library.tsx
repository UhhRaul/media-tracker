import { useMemo, useState } from 'react'
import { Library as LibraryIcon, Search } from 'lucide-react'
import type { Category, Status } from '../types'
import { CATEGORIES } from '../lib/categories'
import { useLibrary } from '../store/LibraryContext'
import { MediaCard } from '../components/MediaCard'
import { EmptyState, Pills } from '../components/ui'

type CatFilter = Category | 'all'
type StatusFilter = Status | 'all'
type Sort = 'updated' | 'title' | 'score' | 'completed'

export function Library() {
  const { items } = useLibrary()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<CatFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<Sort>('updated')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = items.filter(
      (i) =>
        (cat === 'all' || i.category === cat) &&
        (status === 'all' || i.status === status) &&
        (!needle || i.title.toLowerCase().includes(needle) || i.notes.toLowerCase().includes(needle)),
    )
    const sorters: Record<Sort, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      title: (a, b) => a.title.localeCompare(b.title),
      score: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
      completed: (a, b) => (b.completionDate ?? '').localeCompare(a.completionDate ?? ''),
    }
    return list.sort(sorters[sort])
  }, [items, q, cat, status, sort])

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of items) m.set(i.category, (m.get(i.category) ?? 0) + 1)
    return m
  }, [items])

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input className="field pl-9" placeholder="Search titles and notes" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="field w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="updated">Recent</option>
          <option value="title">A–Z</option>
          <option value="score">Score</option>
          <option value="completed">Finished</option>
        </select>
      </div>
      <Pills<CatFilter>
        value={cat}
        onChange={setCat}
        options={[{ key: 'all', label: `All ${items.length}` }, ...CATEGORIES.map((c) => ({ key: c.key as CatFilter, label: `${c.plural} ${counts.get(c.key) ?? 0}` }))]}
      />
      <Pills<StatusFilter>
        value={status}
        onChange={setStatus}
        options={[
          { key: 'all', label: 'Any status' },
          { key: 'planned', label: 'Planned' },
          { key: 'in_progress', label: 'In Progress' },
          { key: 'completed', label: 'Completed' },
          { key: 'dropped', label: 'Dropped' },
        ]}
      />
      <div className="pt-1">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<LibraryIcon className="h-5 w-5" />}
            title={items.length === 0 ? 'Your library is empty' : 'No matches'}
            body={items.length === 0 ? 'Tap "+ Log Media" to add your first movie, show, book, comic, game or podcast.' : 'Try a different search or filter.'}
          />
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {filtered.map((i) => (
              <MediaCard key={i.id} item={i} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
