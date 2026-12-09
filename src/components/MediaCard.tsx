import { useState } from 'react'
import { CheckCircle2, ListOrdered, Plus, Trophy } from 'lucide-react'
import type { MediaItem } from '../types'
import { progressPct, progressText, statusLabel, CATEGORY_MAP, entryNoun } from '../lib/categories'
import { shortDate } from '../lib/dates'
import { todayISO } from '../lib/storage'
import { hasEntries, isSeriesCategory, onLeaderboard, poolEligible } from '../lib/ranking'
import { findEntry, makeEntry, progressAfterLogging } from '../lib/series'
import { useLibrary, useUi } from '../store/LibraryContext'
import { episodeAverage } from '../store/targets'
import { fillEntryTitles } from '../store/titles'
import { CategoryBadge, CoverArt, ScorePill } from './ui'
import { BingeWormIcon, WormProgress } from './worm'

/** Status wording, including "Caught up" for completed-but-ongoing series. */
export function displayStatus(item: MediaItem): string {
  if (item.status === 'completed' && isSeriesCategory(item.category) && !item.seriesEnded) return 'Caught up'
  return statusLabel(item.category, item.status)
}

export function MediaCard({ item, quickActions = false }: { item: MediaItem; quickActions?: boolean }) {
  const lib = useLibrary()
  const ui = useUi()
  const [choosing, setChoosing] = useState(false)
  const series = isSeriesCategory(item.category)
  const podcast = item.category === 'podcast'
  const withEntries = hasEntries(item.category)
  const eligible = poolEligible(item)
  const caughtUp = series && item.status === 'completed' && !item.seriesEnded
  const progress = progressText(item)
  const pct = progressPct(item)
  const entries = withEntries ? lib.entriesOf(item.id) : []
  const avg = withEntries ? episodeAverage(entries) : null
  const unit = item.category === 'game' ? item.progress.unit : CATEGORY_MAP[item.category].unit

  const bump = () => {
    const p = item.progress
    const next = (p.current ?? 0) + 1
    if (podcast) {
      const entry = findEntry(lib.entries, item, null, next) ?? makeEntry(item, null, next)
      lib.upsertEntry(entry)
      lib.upsert(progressAfterLogging(item, null, next))
      void fillEntryTitles(item, [entry], lib.setEntryTitles)
      ui.openRate(entry.id)
      return
    }
    if (series) {
      if (item.seriesEnded && p.total != null && next > p.total) return
      const season = p.season ?? 1
      const entry = findEntry(lib.entries, item, season, next) ?? makeEntry(item, season, next)
      lib.upsertEntry(entry)
      lib.upsert(progressAfterLogging(item, season, next))
      void fillEntryTitles(item, [entry], lib.setEntryTitles)
      ui.openRank([{ kind: 'entry', id: entry.id }])
      return
    }
    if (p.total != null && next > p.total) return
    lib.upsert({ ...item, progress: { ...p, current: next } })
  }

  const complete = (ended: boolean) => {
    const done: MediaItem = {
      ...item,
      status: 'completed',
      seriesEnded: series ? ended : item.seriesEnded,
      completionDate: item.completionDate ?? todayISO(),
      progress: item.progress.total != null ? { ...item.progress, current: item.progress.total } : item.progress,
    }
    lib.upsert(done)
    setChoosing(false)
    if (poolEligible(done)) ui.openRank([{ kind: 'item', id: item.id }])
  }

  const openMain = () => (withEntries ? ui.openSeries(item.id) : ui.openLog(item))

  return (
    <div className="card flex min-w-0 gap-3 p-3 transition hover:border-zinc-700">
      <button onClick={openMain} className="shrink-0" aria-label={`Open ${item.title}`}>
        <CoverArt item={item} className="w-14 sm:w-16" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <button onClick={openMain} className="min-w-0 text-left">
            <p className="truncate font-semibold leading-tight">{item.title}</p>
            {item.meta && (item.meta.year || item.meta.creator) && (
              <p className="truncate text-[11px] text-zinc-500">{[item.meta.year, item.meta.creator].filter(Boolean).join(' · ')}</p>
            )}
          </button>
          {eligible && <ScorePill item={item} onClick={() => ui.openScore({ kind: 'item', id: item.id })} />}
          {podcast && onLeaderboard(item) && <ScorePill item={item} onClick={() => ui.openSeries(item.id)} />}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
          <CategoryBadge category={item.category} />
          <span className={caughtUp ? 'text-sky-300' : ''}>{displayStatus(item)}</span>
          {item.status === 'completed' && item.completionDate && !caughtUp && <span>· {shortDate(item.completionDate)}</span>}
        </div>
        {progress && (item.status !== 'completed' || caughtUp) && (
          <div className="mt-2 flex items-center justify-between text-xs text-zinc-400">
            <span className="tabular-nums">{progress}</span>
            {pct != null && <span className="tabular-nums">{Math.round(pct)}%</span>}
          </div>
        )}
        {/* Movies (and anything without a total) are one-offs: a short worm that turns green when finished. Everything else, books with a chapter count included: one segment per episode/issue/chapter/level. */}
        <WormProgress
          className={progress && (item.status !== 'completed' || caughtUp) ? 'mt-1' : 'mt-2'}
          current={item.progress.current}
          total={item.category === 'movie' ? null : item.progress.total}
          done={item.status === 'completed' && !caughtUp}
        />
        {withEntries && (
          <button onClick={() => ui.openSeries(item.id)} className="mt-2 inline-flex items-center gap-1 text-xs text-green-300 hover:text-green-200">
            <ListOrdered className="h-3.5 w-3.5" />
            {entries.length} {entryNoun(item.category)}
            {entries.length === 1 ? '' : 's'}
            {avg && <> · avg ★ {avg.avg.toFixed(2)}</>}
          </button>
        )}
        {quickActions && !choosing && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {item.category !== 'movie' && (
              <button onClick={bump} className="btn-ghost px-2.5 py-1 text-xs">
                <Plus className="h-3.5 w-3.5" /> {caughtUp ? 'New' : '1'} {unit}
              </button>
            )}
            {series && (
              <button onClick={() => ui.openBinge(item.id)} className="btn-ghost px-2.5 py-1 text-xs">
                <BingeWormIcon /> Binged
              </button>
            )}
            {!caughtUp && (
              <button onClick={() => (series ? setChoosing(true) : complete(false))} className="btn-ghost px-2.5 py-1 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" /> Finished
              </button>
            )}
            {caughtUp && (
              <button onClick={() => complete(true)} className="btn-ghost px-2.5 py-1 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" /> Series ended
              </button>
            )}
          </div>
        )}
        {choosing && (
          <div className="mt-2.5 rounded-lg bg-zinc-900 p-2">
            <p className="mb-1.5 text-xs text-zinc-400">Is the series over?</p>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => complete(true)} className="btn-primary px-2.5 py-1 text-xs">
                Series ended
              </button>
              <button onClick={() => complete(false)} className="btn-ghost px-2.5 py-1 text-xs">
                Caught up, more coming
              </button>
              <button onClick={() => setChoosing(false)} className="px-2 text-xs text-zinc-500">
                Cancel
              </button>
            </div>
          </div>
        )}
        {!quickActions && eligible && (
          <button onClick={() => ui.openRank([{ kind: 'item', id: item.id }])} className={`${withEntries ? 'ml-3' : ''} mt-2 inline-flex items-center gap-1 text-xs text-green-300 hover:text-green-200`}>
            <Trophy className="h-3.5 w-3.5" /> {item.rating == null ? 'Rank' : 'Re-rank'}
          </button>
        )}
      </div>
    </div>
  )
}
