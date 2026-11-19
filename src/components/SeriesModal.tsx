import { useEffect, useMemo, useState } from 'react'
import { ListOrdered, Pencil, Plus, Trash2, Trophy } from 'lucide-react'
import type { SubEntry } from '../types'
import { CATEGORY_MAP, entryCode, entryNoun, itemNoun } from '../lib/categories'
import { poolEligible } from '../lib/ranking'
import { byEpisodeOrder, findEntry, makeEntry, progressAfterLogging } from '../lib/series'
import { shortDate } from '../lib/dates'
import { useLibrary, useUi } from '../store/LibraryContext'
import { episodeAverage } from '../store/targets'
import { fillEntryTitles } from '../store/titles'
import { CategoryBadge, CoverArt, Modal, Pills, ScorePill } from './ui'
import { displayStatus } from './MediaCard'
import { BingeWormIcon } from './worm'

type Order = 'rank' | 'order'

export function SeriesModal({ itemId, onClose }: { itemId: string | null; onClose: () => void }) {
  const lib = useLibrary()
  const ui = useUi()
  const item = itemId ? lib.get(itemId) : undefined
  const entries = useMemo(() => (itemId ? lib.entriesOf(itemId) : []), [lib, itemId])
  const [order, setOrder] = useState<Order>('rank')
  const [season, setSeason] = useState('1')
  const [number, setNumber] = useState('1')
  const [title, setTitle] = useState('')
  const [confirmDel, setConfirmDel] = useState<string | null>(null)

  // Default the log form to the next episode/issue.
  useEffect(() => {
    if (!item) return
    setSeason(String(item.progress.season ?? 1))
    setNumber(String((item.progress.current ?? 0) + 1))
    setTitle('')
    setConfirmDel(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId, item?.progress.current, item?.progress.season])

  if (!itemId || !item) return null
  const cfg = CATEGORY_MAP[item.category]
  const noun = entryNoun(item.category)
  const Noun = noun[0].toUpperCase() + noun.slice(1)
  const isTv = item.category === 'tv'
  const podcast = item.category === 'podcast'
  const rateOrRank = (id: string) => (podcast ? ui.openRate(id) : ui.openRank([{ kind: 'entry', id }]))
  const avg = episodeAverage(entries)
  const waiting = entries.filter((e) => e.rating == null || e.provisional).sort(byEpisodeOrder)
  const ranked = entries.filter((e) => e.rating != null).sort((a, b) => b.rating! - a.rating!)
  const rankOf = new Map(ranked.map((e, i) => [e.id, i + 1]))
  const list = order === 'rank' ? [...ranked, ...entries.filter((e) => e.rating == null)] : [...entries].sort(byEpisodeOrder)

  const log = (andRank: boolean) => {
    const n = Number(number)
    const s = isTv ? Math.max(1, Number(season) || 1) : null
    if (!Number.isFinite(n) || n < 0) return
    const existing = findEntry(lib.entries, item, s, n)
    const entry = existing ? { ...existing, title: title.trim() || existing.title } : makeEntry(item, s, n, title.trim())
    lib.upsertEntry(entry)
    lib.upsert(progressAfterLogging(item, s, n))
    void fillEntryTitles(item, [entry], lib.setEntryTitles)
    if (andRank) rateOrRank(entry.id)
  }

  const eligible = poolEligible(item)

  return (
    <Modal open onClose={onClose} title={`${Noun}s`} wide>
      <div className="flex items-start gap-4">
        <CoverArt item={item} className="w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <CategoryBadge category={item.category} />
          <p className="mt-1 truncate text-lg font-semibold">{item.title}</p>
          <p className="text-xs text-zinc-400">
            {displayStatus(item)}
            {!podcast && <> · {item.seriesEnded ? 'Series ended' : 'Ongoing'}</>}
            {item.rating != null && (eligible || podcast) && <> · ★ {item.rating.toFixed(2)} overall</>}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => ui.openLog(item)}>
              <Pencil className="h-3.5 w-3.5" /> Edit {itemNoun(item.category)}
            </button>
            {!podcast && (
              <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => ui.openBinge(item.id)}>
                <BingeWormIcon /> Binged
              </button>
            )}
            {eligible && (
              <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => ui.openRank([{ kind: 'item', id: item.id }])}>
                <Trophy className="h-3.5 w-3.5" /> {item.rating == null ? 'Rank' : 'Re-rank'} vs other {cfg.plural}
              </button>
            )}
          </div>
        </div>
      </div>

      {podcast && (
        <p className="mt-4 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
          Rate each episode directly. The podcast's score is the average of its rated episodes, and it sorts itself on the Podcasts leaderboard.
        </p>
      )}
      {!eligible && !podcast && (
        <p className="mt-4 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
          {noun === 'episode' ? 'Episodes' : 'Issues'} are ranked against each other here. The {itemNoun(item.category)} itself joins the {cfg.plural} leaderboard once it's
          completed and marked <span className="text-zinc-200">Series ended</span>.
        </p>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label={`${Noun}s logged`} value={String(entries.length)} />
        <Stat label={podcast ? 'Rated' : 'Ranked'} value={String(ranked.length)} />
        <Stat label="Average" value={avg ? `★ ${avg.avg.toFixed(2)}` : '—'} />
      </div>

      <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
        <p className="label">Log {noun}</p>
        <div className="flex gap-2">
          {isTv && (
            <input
              className="field w-16 tabular-nums"
              type="number"
              min={1}
              inputMode="numeric"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              aria-label="Season"
              placeholder="S"
            />
          )}
          <input
            className="field w-16 tabular-nums"
            type="number"
            min={0}
            inputMode="numeric"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            aria-label={`${Noun} number`}
            placeholder="#"
          />
          <input className="field flex-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${Noun} title (optional)`} />
        </div>
        <div className="mt-2 flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => log(false)} disabled={number === ''}>
            Log only
          </button>
          <button className="btn-primary flex-1" onClick={() => log(true)} disabled={number === ''}>
            <Plus className="h-4 w-4" /> Log &amp; {podcast ? 'rate' : 'rank'}
          </button>
        </div>
      </div>

      {waiting.length > 0 && !podcast && (
        <button className="btn-ghost mt-3 w-full" onClick={() => ui.openRank(waiting.map((e) => ({ kind: 'entry', id: e.id })))}>
          <ListOrdered className="h-4 w-4" /> Rank {waiting.length} waiting {noun}
          {waiting.length === 1 ? '' : 's'}
        </button>
      )}

      {entries.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="label mb-0">{order === 'rank' ? 'Leaderboard' : 'In order'}</p>
            <Pills<Order>
              value={order}
              onChange={setOrder}
              options={[
                { key: 'rank', label: 'By rank' },
                { key: 'order', label: isTv ? 'By episode' : 'By issue' },
              ]}
            />
          </div>
          <ol className="card divide-y divide-zinc-800/80">
            {list.map((e) => (
              <EntryRow
                key={e.id}
                entry={e}
                code={entryCode(e, item.category)}
                rank={rankOf.get(e.id) ?? null}
                confirming={confirmDel === e.id}
                actionLabel={podcast ? 'Rate' : 'Rank'}
                onScore={() => (podcast ? ui.openRate(e.id) : ui.openScore({ kind: 'entry', id: e.id }))}
                onRank={() => rateOrRank(e.id)}
                onDelete={() => {
                  if (confirmDel === e.id) {
                    lib.removeEntry(e.id)
                    setConfirmDel(null)
                  } else setConfirmDel(e.id)
                }}
              />
            ))}
          </ol>
        </div>
      )}
    </Modal>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-900 px-2 py-2">
      <p className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-0.5 font-bold tabular-nums">{value}</p>
    </div>
  )
}

function EntryRow({
  entry,
  code,
  rank,
  confirming,
  actionLabel,
  onScore,
  onRank,
  onDelete,
}: {
  entry: SubEntry
  code: string
  rank: number | null
  confirming: boolean
  actionLabel: string
  onScore: () => void
  onRank: () => void
  onDelete: () => void
}) {
  return (
    <li className="flex items-center gap-2.5 px-3 py-2">
      <span className="w-7 shrink-0 text-center text-xs font-bold tabular-nums text-zinc-500">{rank ? `#${rank}` : '–'}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">
          <span className="font-semibold tabular-nums">{code}</span>
          {entry.title && <span className="text-zinc-400"> · {entry.title}</span>}
        </p>
        <p className="text-[11px] text-zinc-500">{shortDate(entry.date)}</p>
      </div>
      {entry.rating == null ? (
        <button className="btn-ghost px-2 py-1 text-xs" onClick={onRank}>
          {actionLabel}
        </button>
      ) : (
        <ScorePill item={entry} onClick={onScore} />
      )}
      <button
        onClick={onDelete}
        className={`rounded-md p-1.5 text-xs ${confirming ? 'bg-red-600/20 text-red-300' : 'text-zinc-600 hover:text-zinc-300'}`}
        aria-label={confirming ? 'Confirm delete' : 'Delete'}
      >
        {confirming ? 'Delete?' : <Trash2 className="h-3.5 w-3.5" />}
      </button>
    </li>
  )
}
