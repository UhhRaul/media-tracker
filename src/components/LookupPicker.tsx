import { useEffect, useState } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import type { Category } from '../types'
import { enrichResult, getLookupStatus, LookupError, PROVIDER_FOR, PROVIDER_INFO, searchMedia, type LookupResult, type LookupStatus } from '../lib/lookup'

/** Search button + results list for filling an entry from an online database. */
export function LookupPicker({
  category,
  query,
  onPick,
  searchSignal,
}: {
  category: Category
  query: string
  onPick: (r: LookupResult) => void
  /** bump to trigger a search from outside (e.g. Enter in the title field) */
  searchSignal: number
}) {
  const [status, setStatus] = useState<LookupStatus | null | undefined>(undefined)
  const [results, setResults] = useState<LookupResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState<string | null>(null)
  const [error, setError] = useState('')
  const provider = PROVIDER_FOR[category]
  const info = PROVIDER_INFO[provider]
  const ready = !!status?.[provider]

  useEffect(() => {
    let live = true
    getLookupStatus().then((s) => live && setStatus(s))
    return () => {
      live = false
    }
  }, [])

  // New category → old results no longer apply.
  useEffect(() => {
    setResults(null)
    setError('')
  }, [category])

  const run = async () => {
    if (!ready || !query.trim()) return
    setBusy(true)
    setError('')
    try {
      const r = await searchMedia(category, query)
      setResults(r)
      if (!r.length) setError(`No matches on ${info.name}. Try a shorter title.`)
    } catch (e) {
      setResults(null)
      setError(e instanceof LookupError ? e.message : 'Search failed.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (searchSignal > 0) void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchSignal])

  const pick = async (r: LookupResult) => {
    setPicking(r.key)
    const full = await enrichResult(category, r)
    setPicking(null)
    setResults(null)
    onPick(full)
  }

  if (status === undefined) return null
  if (status === null)
    return <p className="text-[11px] text-zinc-500">Online search (covers, years, episode titles) works when you run the app on your computer.</p>

  return (
    <div>
      <div className="flex items-center gap-2">
        <button type="button" className="btn-ghost px-2.5 py-1.5 text-xs" onClick={run} disabled={!ready || !query.trim() || busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Search {info.name}
        </button>
        {!ready && (
          <span className="text-[11px] text-zinc-500">
            Needs a free {info.name} key (<span className="font-mono">{info.envVar}</span>). See Import / Export → Data sources.
          </span>
        )}
        {ready && !results && !error && <span className="text-[11px] text-zinc-500">Fills cover, year and counts</span>}
      </div>
      {error && <p className="mt-1.5 text-xs text-amber-300">{error}</p>}
      {results && results.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5">
            <span className="text-[11px] uppercase tracking-wide text-zinc-500">Results from {info.name}</span>
            <button type="button" onClick={() => setResults(null)} className="text-zinc-500 hover:text-zinc-200" aria-label="Close results">
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="max-h-72 divide-y divide-zinc-800 overflow-y-auto">
            {results.map((r) => (
              <li key={r.key}>
                <button type="button" onClick={() => pick(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-zinc-800/70" disabled={!!picking}>
                  {r.coverUrl ? (
                    <img src={r.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[2/3] w-9 shrink-0 rounded object-cover bg-zinc-800" />
                  ) : (
                    <div className="aspect-[2/3] w-9 shrink-0 rounded bg-zinc-800" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.title}</p>
                    <p className="truncate text-xs text-zinc-500">{r.subtitle || '—'}</p>
                  </div>
                  {picking === r.key && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-400" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
