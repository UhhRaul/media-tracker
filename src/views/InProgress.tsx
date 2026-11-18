import { Hourglass, Plus } from 'lucide-react'
import { useLibrary, useUi } from '../store/LibraryContext'
import { MediaCard } from '../components/MediaCard'
import { EmptyState } from '../components/ui'

export function InProgress() {
  const { items } = useLibrary()
  const ui = useUi()
  const active = items.filter((i) => i.status === 'in_progress').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const caughtUp = items
    .filter((i) => (i.category === 'tv' || i.category === 'comic') && i.status === 'completed' && !i.seriesEnded)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const upNext = items.filter((i) => i.status === 'planned').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)

  return (
    <div className="space-y-6">
      <section>
        <SectionTitle title="In Progress" count={active.length} />
        {active.length === 0 ? (
          <EmptyState
            icon={<Hourglass className="h-5 w-5" />}
            title="Nothing in progress"
            body="Log a show, book, comic, game or podcast you're working through and track it here."
            action={
              <button className="btn-primary" onClick={() => ui.openLog()}>
                <Plus className="h-4 w-4" /> Log Media
              </button>
            }
          />
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {active.map((i) => (
              <MediaCard key={i.id} item={i} quickActions />
            ))}
          </div>
        )}
      </section>
      {caughtUp.length > 0 && (
        <section>
          <SectionTitle title="Caught Up · Ongoing" count={caughtUp.length} />
          <div className="grid gap-2.5 md:grid-cols-2">
            {caughtUp.map((i) => (
              <MediaCard key={i.id} item={i} quickActions />
            ))}
          </div>
        </section>
      )}
      {upNext.length > 0 && (
        <section>
          <SectionTitle title="Up Next" count={items.filter((i) => i.status === 'planned').length} />
          <div className="grid gap-2.5 md:grid-cols-2">
            {upNext.map((i) => (
              <MediaCard key={i.id} item={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="mb-3 flex items-baseline gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
      {title}
      {count != null && <span className="text-xs font-normal text-zinc-600">{count}</span>}
    </h2>
  )
}
