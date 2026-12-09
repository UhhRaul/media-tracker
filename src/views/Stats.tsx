import { useMemo, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { ChartPie, Star } from 'lucide-react'
import type { Category, MediaItem } from '../types'
import { CATEGORIES, CATEGORY_MAP } from '../lib/categories'
import { RANGES, inRange, monthYearLabel, shortDate, type RangeKey } from '../lib/dates'
import { useLibrary, useUi } from '../store/LibraryContext'
import { isFinished } from '../lib/ranking'
import { CategoryBadge, CoverArt, EmptyState, Pills } from '../components/ui'

interface Slice {
  key: Category
  name: string
  value: number
  color: string
}

export function Stats() {
  const { items } = useLibrary()
  const ui = useUi()
  const [range, setRange] = useState<RangeKey>('year')
  const [focus, setFocus] = useState<Category | null>(null)

  const completed = useMemo(
    () => items.filter((i) => isFinished(i) && inRange(i.completionDate, range)),
    [items, range],
  )

  const slices: Slice[] = useMemo(
    () =>
      CATEGORIES.map((c) => ({ key: c.key, name: c.plural, color: c.color, value: completed.filter((i) => i.category === c.key).length })).filter(
        (s) => s.value > 0,
      ),
    [completed],
  )

  const total = completed.length
  const scored = completed.filter((i) => i.rating != null)
  const avg = scored.length ? scored.reduce((s, i) => s + i.rating!, 0) / scored.length : null
  const best = [...scored].sort((a, b) => b.rating! - a.rating!)[0]

  const timeline = useMemo(() => {
    const list = completed
      .filter((i) => (!focus || i.category === focus) && i.completionDate)
      .sort((a, b) => b.completionDate!.localeCompare(a.completionDate!))
    const groups: { label: string; items: MediaItem[] }[] = []
    for (const it of list) {
      const label = monthYearLabel(it.completionDate!)
      const g = groups[groups.length - 1]
      if (g && g.label === label) g.items.push(it)
      else groups.push({ label, items: [it] })
    }
    return groups
  }, [completed, focus])
  const undated = completed.filter((i) => !i.completionDate).length

  return (
    <div className="space-y-5">
      <Pills<RangeKey> value={range} onChange={(r) => setRange(r)} options={RANGES} />

      <div className="grid grid-cols-3 gap-2.5">
        <Tile label="Completed" value={String(total)} />
        <Tile label="Avg score" value={avg != null ? avg.toFixed(2) : '—'} />
        <Tile label="Top pick" value={best ? best.title : '—'} small />
      </div>

      {total === 0 ? (
        <EmptyState icon={<ChartPie className="h-5 w-5" />} title="Nothing finished in this range" body="Completed items with a completion date show up here." />
      ) : (
        <div className="card p-4">
          <h3 className="text-sm font-semibold">Completed by category</h3>
          <p className="mb-2 text-xs text-zinc-500">Tap a slice or row to filter the timeline. Ongoing series count once they've ended.</p>
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative h-56 w-56 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={slices}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="62%"
                    outerRadius="95%"
                    paddingAngle={slices.length > 1 ? 1.5 : 0}
                    cornerRadius={4}
                    stroke="var(--color-zinc-900)"
                    strokeWidth={2}
                    isAnimationActive={false}
                    onClick={(_, idx) => setFocus((f) => (f === slices[idx].key ? null : slices[idx].key))}
                  >
                    {slices.map((s) => (
                      <Cell key={s.key} fill={s.color} opacity={focus && focus !== s.key ? 0.3 : 1} style={{ cursor: 'pointer', outline: 'none' }} />
                    ))}
                  </Pie>
                  <Tooltip
                    cursor={false}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const s = payload[0].payload as Slice
                      return (
                        <div className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs shadow-xl">
                          <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                            {s.name}
                          </div>
                          <div className="mt-0.5 tabular-nums text-zinc-400">
                            {s.value} · {Math.round((s.value / total) * 100)}%
                          </div>
                        </div>
                      )
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold tabular-nums">{focus ? slices.find((s) => s.key === focus)?.value ?? 0 : total}</span>
                <span className="text-xs text-zinc-500">{focus ? CATEGORY_MAP[focus].plural : 'finished'}</span>
              </div>
            </div>
            <table className="w-full text-sm">
              <tbody>
                {slices.map((s) => (
                  <tr
                    key={s.key}
                    onClick={() => setFocus((f) => (f === s.key ? null : s.key))}
                    className={`cursor-pointer border-b border-zinc-800/60 last:border-0 ${focus && focus !== s.key ? 'opacity-40' : ''}`}
                  >
                    <td className="py-2">
                      <span className="flex items-center gap-2 text-zinc-200">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                        {s.name}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums text-zinc-100">{s.value}</td>
                    <td className="w-14 py-2 text-right tabular-nums text-zinc-500">{Math.round((s.value / total) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {timeline.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Timeline</h2>
            {focus && (
              <button className="text-xs text-green-300" onClick={() => setFocus(null)}>
                Showing {CATEGORY_MAP[focus].plural} · clear
              </button>
            )}
          </div>
          <div className="space-y-6">
            {timeline.map((g) => (
              <div key={g.label}>
                <div className="sticky top-14 z-10 -mx-1 mb-2 flex items-baseline gap-2 bg-zinc-950/90 px-1 py-1 backdrop-blur">
                  <h3 className="font-semibold">{g.label}</h3>
                  <span className="text-xs text-zinc-500">{g.items.length} finished</span>
                </div>
                <ol className="relative ml-3 space-y-3 border-l border-zinc-800 pl-5">
                  {g.items.map((it) => (
                    <li key={it.id} className="relative">
                      <span
                        className="absolute -left-[26px] top-4 h-2.5 w-2.5 rounded-full ring-4 ring-zinc-950"
                        style={{ background: CATEGORY_MAP[it.category].color }}
                      />
                      <button onClick={() => ui.openLog(it)} className="card flex w-full items-center gap-3 p-2.5 text-left hover:border-zinc-700">
                        <CoverArt item={it} className="w-11 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{it.title}</p>
                          <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                            <CategoryBadge category={it.category} />
                            {shortDate(it.completionDate)}
                          </div>
                        </div>
                        {it.rating != null ? (
                          <span className="flex items-center gap-1 text-sm font-semibold tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {it.rating.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-600">Unranked</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          {undated > 0 && range === 'all' && <p className="mt-4 text-xs text-zinc-500">{undated} completed item(s) have no completion date and aren't on the timeline.</p>}
        </section>
      )}
    </div>
  )
}

function Tile({ label, value, small = false }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="card px-3 py-3">
      <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 truncate font-bold tabular-nums ${small ? 'text-sm leading-6' : 'text-2xl'}`}>{value}</p>
    </div>
  )
}
