import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { WormLoader } from './worm'
import type { Category } from '../types'
import { canSearch, steamFallbackCover, enrichResult, getLookupStatus, searchMedia, type LookupResult, type LookupStatus } from '../lib/lookup'

const DEBOUNCE_MS = 450
const MIN_CHARS = 2

/**
 * Search-as-you-type suggestions under the title field. Sources stay invisible: the user just types and
 * taps a match. Silent when lookups aren't available (no server step, or no key for this category).
 */
export function LookupPicker({
  category,
  query,
  active,
  onPick,
  searchNow,
}: {
  category: Category
  query: string
  /** only search after the user has typed (not for a pre-filled title when editing) */
  active: boolean
  onPick: (r: LookupResult) => void
  /** bump to search immediately (Enter in the title field) */
  searchNow: number
}) {
  const [status, setStatus] = useState<LookupStatus | null | undefined>(undefined)
  const [results, setResults] = useState<LookupResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const seq = useRef(0)
  const ready = canSearch(status, category)

  useEffect(() => {
    let live = true
    getLookupStatus().then((s) => live && setStatus(s))
    return () => {
      live = false
    }
  }, [])

  const run = async (q: string) => {
    const id = ++seq.current
    if (!ready || q.trim().length < MIN_CHARS) {
      setResults(null)
      setBusy(false)
      return
    }
    setBusy(true)
    setFailed(false)
    try {
      const r = await searchMedia(category, q)
      if (id === seq.current) setResults(r)
    } catch {
      if (id === seq.current) {
        setResults(null)
        setFailed(true)
      }
    } finally {
      if (id === seq.current) setBusy(false)
    }
  }

  // Debounced search while typing; re-run when the category changes.
  useEffect(() => {
    if (!active) {
      seq.current++
      setResults(null)
      setBusy(false)
      return
    }
    // Comics wait a little longer: Metron allows ~20 searches a minute.
    const t = setTimeout(() => void run(query), category === 'comic' ? DEBOUNCE_MS * 2 : DEBOUNCE_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, category, active, ready])

  useEffect(() => {
    if (searchNow > 0) void run(query)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchNow])

  const pick = async (r: LookupResult) => {
    setPicking(r.key)
    const full = await enrichResult(category, r)
    setPicking(null)
    seq.current++
    setResults(null)
    onPick(full)
  }

  if (!active || !ready) return null
  if (busy && !results)
    return (
      <p className="flex items-center gap-2 text-xs text-zinc-500">
        <WormLoader label="Searching" /> Looking for matches…
      </p>
    )
  if (failed) return <p className="text-xs text-zinc-500">Couldn't reach search right now. You can still fill this in by hand.</p>
  if (!results) return null
  if (results.length === 0) return <p className="text-xs text-zinc-500">No matches. Keep typing, or fill it in by hand.</p>

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-zinc-500">
          Tap a match to fill in the details {busy && <WormLoader className="h-3 w-9" label="Searching" />}
        </span>
        <button
          type="button"
          onClick={() => {
            seq.current++
            setResults(null)
          }}
          className="text-zinc-500 hover:text-zinc-200"
          aria-label="Hide matches"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="max-h-72 divide-y divide-zinc-800 overflow-y-auto">
        {results.map((r) => (
          <li key={r.key}>
            <button type="button" onClick={() => pick(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-zinc-800/70" disabled={!!picking}>
              {r.coverUrl ? (
                <img
                  src={r.coverUrl}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const alt = steamFallbackCover(e.currentTarget.src)
                    if (alt) e.currentTarget.src = alt
                    else e.currentTarget.style.visibility = 'hidden'
                  }}
                  className="aspect-[2/3] w-9 shrink-0 rounded bg-zinc-800 object-cover"
                />
              ) : (
                <div className="aspect-[2/3] w-9 shrink-0 rounded bg-zinc-800" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{r.title}</p>
                <p className="truncate text-xs text-zinc-500">{r.subtitle || '—'}</p>
              </div>
              {picking === r.key && <WormLoader className="shrink-0" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
