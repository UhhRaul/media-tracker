import { useMemo, useState } from 'react'
import { ListOrdered, Sparkles, Trophy } from 'lucide-react'
import type { Category } from '../types'
import { CATEGORIES, CATEGORY_MAP } from '../lib/categories'
import { hasEntries, isSeriesCategory, onLeaderboard, poolEligible, unrankedQueue } from '../lib/ranking'
import { entryNoun } from '../lib/categories'
import { episodeAverage } from '../store/targets'
import { displayStatus } from '../components/MediaCard'
import { useLibrary, useUi } from '../store/LibraryContext'
import { CategoryBadge, CoverArt, EmptyState, Pills, ScorePill } from '../components/ui'
import { SectionTitle } from './InProgress'
import { RankWorm } from '../components/worm'

export function Rankings() {
  const { items, entries } = useLibrary()
  const ui = useUi()
  const [cat, setCat] = useState<Category>('movie')

  const queue = useMemo(() => unrankedQueue(items), [items])
  const board = useMemo(
    () => items.filter((i) => i.category === cat && onLeaderboard(i)).sort((a, b) => b.rating! - a.rating! || a.title.localeCompare(b.title)),
    [items, cat],
  )
  const unranked = useMemo(() => items.filter((i) => i.category === cat && poolEligible(i) && i.rating == null), [items, cat])
  const series = isSeriesCategory(cat)
  const ongoing = useMemo(
    () =>
      series
        ? items
            .filter((i) => i.category === cat && !poolEligible(i) && (i.status !== 'planned' || entries.some((e) => e.parentId === i.id)))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : [],
    [items, entries, cat, series],
  )
  const seriesIds = new Set(items.filter((i) => isSeriesCategory(i.category)).map((i) => i.id))
  const entriesWaiting = entries.filter((e) => seriesIds.has(e.parentId) && (e.rating == null || e.provisional)).length
  const podcast = cat === 'podcast'
  const openRow = (id: string) => (hasEntries(cat) ? ui.openSeries(id) : ui.openLog(items.find((i) => i.id === id)))
  const unratedPodcasts = podcast ? items.filter((i) => i.category === 'podcast' && i.rating == null && i.status !== 'planned') : []
  const catQueue = queue.filter((i) => i.category === cat)

  return (
    <div className="space-y-4">
      {queue.length > 0 && (
        <div className="card flex items-center gap-3 border-green-500/30 bg-gradient-to-r from-green-600/15 to-transparent p-4">
          <div className="rounded-full bg-green-500/20 p-2 text-green-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Unranked Queue</p>
            <p className="text-xs text-zinc-400">
              {queue.length} finished {queue.length === 1 ? 'item needs' : 'items need'} a proper ranking across{' '}
              {new Set(queue.map((q) => q.category)).size} {new Set(queue.map((q) => q.category)).size === 1 ? 'category' : 'categories'}.
            </p>
            <div className="mt-2 flex -space-x-2">
              {queue.slice(0, 6).map((q) => (
                <CoverArt key={q.id} item={q} className="w-7 ring-2 ring-zinc-950" compact />
              ))}
            </div>
          </div>
          <button className="btn-primary shrink-0" onClick={() => ui.openRank(queue.map((q) => ({ kind: 'item', id: q.id })))}>
            Start
          </button>
        </div>
      )}

      {entriesWaiting > 0 && (
        <p className="text-xs text-zinc-500">
          {entriesWaiting} episode/issue ranking{entriesWaiting === 1 ? '' : 's'} waiting inside your shows and comics. Open a series to rank them.
        </p>
      )}

      <Pills<Category> value={cat} onChange={setCat} options={CATEGORIES.map((c) => ({ key: c.key, label: c.plural }))} />

      {series && (
        <p className="text-xs text-zinc-500">
          {CATEGORY_MAP[cat].plural} join this leaderboard once they're completed and the series has ended. {entryNoun(cat) === 'episode' ? 'Episodes' : 'Issues'} are ranked within each series.
        </p>
      )}

      {podcast && (
        <p className="text-xs text-zinc-500">Podcasts aren't compared head-to-head. Each one's score is the average of the episodes you've rated.</p>
      )}

      {board.length === 0 && unranked.length === 0 && ongoing.length === 0 && unratedPodcasts.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title={`No ranked ${CATEGORY_MAP[cat].plural.toLowerCase()} yet`}
          body="Mark something Completed and you'll be asked to rank it. Your leaderboard builds itself from there."
        />
      ) : (
        <>
          {board.length > 0 && (
            <ol className="card divide-y divide-zinc-800/80 overflow-hidden">
              {board.map((item, idx) => (
                <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                  {idx < 3 ? (
                    <span className="flex w-7 shrink-0 justify-center">
                      <RankWorm rank={(idx + 1) as 1 | 2 | 3} />
                    </span>
                  ) : (
                    <span className="w-7 shrink-0 text-center text-sm font-bold tabular-nums text-zinc-500">#{idx + 1}</span>
                  )}
                  <CoverArt item={item} className="w-10 shrink-0" compact />
                  <button className="min-w-0 flex-1 text-left" onClick={() => openRow(item.id)}>
                    <p className="truncate text-sm font-semibold">{item.title}</p>
                    <p className="text-[11px] text-zinc-500">
                      {podcast ? `${entries.filter((e) => e.parentId === item.id && e.rating != null).length} rated episodes` : item.completionDate ?? 'No date'}
                      {item.provisional && ' · provisional'}
                    </p>
                  </button>
                  <ScorePill item={item} onClick={() => (podcast ? ui.openSeries(item.id) : ui.openScore({ kind: 'item', id: item.id }))} />
                </li>
              ))}
            </ol>
          )}
          {unranked.length > 0 && (
            <section>
              <SectionTitle title="Unranked" count={unranked.length} />
              <div className="card divide-y divide-zinc-800/80">
                {unranked.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                    <CoverArt item={item} className="w-10 shrink-0" compact />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{item.title}</p>
                      <CategoryBadge category={item.category} short />
                    </div>
                    <button className="btn-ghost py-1 text-xs" onClick={() => ui.openRank([{ kind: 'item', id: item.id }])}>
                      Rank
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          {unratedPodcasts.length > 0 && (
            <section>
              <SectionTitle title="No rated episodes yet" count={unratedPodcasts.length} />
              <div className="card divide-y divide-zinc-800/80">
                {unratedPodcasts.map((item) => (
                  <button key={item.id} onClick={() => ui.openSeries(item.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-zinc-900">
                    <CoverArt item={item} className="w-10 shrink-0" compact />
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold">{item.title}</p>
                    <span className="text-xs text-green-300">Rate episodes</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {ongoing.length > 0 && (
            <section>
              <SectionTitle title={`Ongoing ${CATEGORY_MAP[cat].plural} · ${entryNoun(cat)} rankings`} count={ongoing.length} />
              <div className="card divide-y divide-zinc-800/80">
                {ongoing.map((item) => {
                  const eps = entries.filter((e) => e.parentId === item.id)
                  const avg = episodeAverage(eps)
                  const waiting = eps.filter((e) => e.rating == null || e.provisional).length
                  return (
                    <button key={item.id} onClick={() => ui.openSeries(item.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-zinc-900">
                      <CoverArt item={item} className="w-10 shrink-0" compact />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{item.title}</p>
                        <p className="text-[11px] text-zinc-500">
                          {displayStatus(item)} · {eps.length} {entryNoun(cat)}
                          {eps.length === 1 ? '' : 's'}
                          {waiting > 0 && <span className="text-green-300"> · {waiting} to rank</span>}
                        </p>
                      </div>
                      {avg ? (
                        <span className="text-xs tabular-nums text-zinc-400">avg ★ {avg.avg.toFixed(2)}</span>
                      ) : (
                        <span className="text-xs text-zinc-600">—</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
          )}
          {catQueue.length > 1 && (
            <button className="btn-ghost w-full" onClick={() => ui.openRank(catQueue.map((q) => ({ kind: 'item', id: q.id })))}>
              <ListOrdered className="h-4 w-4" /> Rank all {catQueue.length} waiting {CATEGORY_MAP[cat].plural}
            </button>
          )}
        </>
      )}
    </div>
  )
}
