import { useEffect, useState } from 'react'
import type { RankTarget, SubEntry, Tier } from '../types'
import { TIERS, entryCode, entryNoun } from '../lib/categories'
import { findEntry, makeEntry, progressAfterLogging } from '../lib/series'
import { useLibrary, useUi } from '../store/LibraryContext'
import { fillEntryTitles } from '../store/titles'
import { CoverArt, Modal } from './ui'
import { BingeWormIcon } from './worm'

const MAX_BINGE = 200

/**
 * "Binged": log a run of episodes/issues at once, tap a gut-feel tier for each,
 * then run the head-to-head comparisons back to back.
 */
export function BingeModal({ itemId, onClose }: { itemId: string | null; onClose: () => void }) {
  const lib = useLibrary()
  const ui = useUi()
  const item = itemId ? lib.get(itemId) : undefined
  const [season, setSeason] = useState('1')
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('1')
  const [logged, setLogged] = useState<SubEntry[] | null>(null)
  const [tiers, setTiers] = useState<Record<string, Tier | undefined>>({})

  useEffect(() => {
    if (!itemId) return
    const it = lib.get(itemId)
    if (!it) return
    const start = (it.progress.current ?? 0) + 1
    const known = it.meta?.seasons?.find((x) => x.n === (it.progress.season ?? 1))?.episodes
    const total = known ?? it.progress.total
    setSeason(String(it.progress.season ?? 1))
    setFrom(String(start))
    setTo(String(total != null && total >= start ? total : start + 3))
    setLogged(null)
    setTiers({})
    // reset only when a different series opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId])

  if (!itemId || !item) return null
  const isTv = item.category === 'tv'
  const noun = entryNoun(item.category)
  const a = Number(from)
  const b = Number(to)
  const count = Number.isFinite(a) && Number.isFinite(b) && b >= a ? b - a + 1 : 0
  const valid = count > 0 && count <= MAX_BINGE && a >= 0

  const logRange = () => {
    if (!valid) return
    const s = isTv ? Math.max(1, Number(season) || 1) : null
    const list: SubEntry[] = []
    for (let n = a; n <= b; n++) list.push(findEntry(lib.entries, item, s, n) ?? makeEntry(item, s, n))
    lib.upsertEntries(list)
    lib.upsert(progressAfterLogging(item, s, b))
    void fillEntryTitles(item, list, lib.setEntryTitles)
    // Only offer ranking for ones that aren't properly ranked yet.
    setLogged(list.filter((e) => e.rating == null || e.provisional))
  }

  const setAll = (t: Tier) => logged && setTiers(Object.fromEntries(logged.map((e) => [e.id, t])))
  const chosen = logged?.filter((e) => tiers[e.id]) ?? []

  const startRanking = () => {
    const targets: RankTarget[] = chosen.map((e) => ({ kind: 'entry', id: e.id, tier: tiers[e.id] }))
    onClose()
    if (targets.length) ui.openRank(targets)
  }

  return (
    <Modal open onClose={onClose} title={`Binged ${noun}s`} wide>
      <div className="mb-4 flex items-center gap-3">
        <CoverArt item={item} className="w-12 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{item.title}</p>
          <p className="text-xs text-zinc-400">{logged ? `Logged ${count} ${noun}s. Now a quick gut check on each.` : `Log a run of ${noun}s in one go.`}</p>
        </div>
      </div>

      {!logged ? (
        <>
          <div className={`grid gap-2 ${isTv ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {isTv && (
              <label className="block">
                <span className="label">Season</span>
                <input
                  className="field tabular-nums"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={season}
                  onChange={(e) => {
                    setSeason(e.target.value)
                    // New season: start at episode 1 and use the known episode count if we have it.
                    const n = Number(e.target.value)
                    const known = item.meta?.seasons?.find((x) => x.n === n)?.episodes
                    if (n !== (item.progress.season ?? 1)) {
                      setFrom('1')
                      if (known) setTo(String(known))
                    }
                  }}
                />
              </label>
            )}
            <label className="block">
              <span className="label">From #</span>
              <input className="field tabular-nums" type="number" min={0} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="block">
              <span className="label">Through #</span>
              <input className="field tabular-nums" type="number" min={0} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            {valid
              ? `${count} ${noun}${count === 1 ? '' : 's'}${isTv ? ` in season ${season}` : ''}. Ones you already logged are kept as they are.`
              : count > MAX_BINGE
                ? `That's more than ${MAX_BINGE} at once. Split it up.`
                : 'Pick a valid range.'}
          </p>
          <button className="btn-primary mt-4 w-full py-3" onClick={logRange} disabled={!valid}>
            <BingeWormIcon className="h-4 w-4" /> Log {valid ? count : ''} {noun}
            {count === 1 ? '' : 's'}
          </button>
        </>
      ) : logged.length === 0 ? (
        <>
          <p className="text-sm text-zinc-400">All of those were already ranked. Progress is updated.</p>
          <button className="btn-primary mt-4 w-full" onClick={onClose}>
            Done
          </button>
        </>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="label mb-0">Set all</span>
            <div className="flex gap-1">
              {TIERS.map((t) => (
                <button key={t.key} onClick={() => setAll(t.key)} className="rounded-md bg-zinc-900 px-2 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800 hover:text-white">
                  {t.emoji} {t.label}
                </button>
              ))}
            </div>
          </div>
          <ol className="card divide-y divide-zinc-800/80">
            {logged.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-semibold tabular-nums">{entryCode(e, item.category)}</span>
                  {lib.getEntry(e.id)?.title && <span className="text-zinc-500"> · {lib.getEntry(e.id)!.title}</span>}
                </span>
                <div className="flex shrink-0 justify-end gap-1">
                  {TIERS.map((t) => {
                    const on = tiers[e.id] === t.key
                    return (
                      <button
                        key={t.key}
                        onClick={() => setTiers((m) => ({ ...m, [e.id]: on ? undefined : t.key }))}
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                          on ? 'bg-green-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 hover:text-zinc-200'
                        }`}
                        aria-pressed={on}
                        title={t.label}
                      >
                        <span className="sm:mr-1">{t.emoji}</span>
                        <span className="hidden sm:inline">{t.label}</span>
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] text-zinc-500">Anything left blank stays unranked. You can rank it later from the {noun}s page.</p>
          <div className="mt-4 flex gap-2">
            <button className="btn-ghost flex-1" onClick={onClose}>
              Rank later
            </button>
            <button className="btn-primary flex-1" onClick={startRanking} disabled={chosen.length === 0}>
              Compare {chosen.length || ''} now
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
