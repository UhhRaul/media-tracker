import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { clampScore, tierForScore } from '../lib/ranking'
import { entryLabel } from '../lib/categories'
import { useLibrary } from '../store/LibraryContext'
import { CoverArt, Modal } from './ui'

/** Direct 0–5 rating for one podcast episode (no comparisons). */
export function EpisodeRater({ entryId, onClose }: { entryId: string | null; onClose: () => void }) {
  const lib = useLibrary()
  const entry = entryId ? lib.getEntry(entryId) : undefined
  const parent = entry ? lib.get(entry.parentId) : undefined
  const [value, setValue] = useState(3)
  const [title, setTitle] = useState('')

  useEffect(() => {
    if (entry) {
      setValue(entry.rating ?? 3)
      setTitle(entry.title)
    }
    // reset only when a different episode opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId])

  // A looked-up title can arrive a moment after the rater opens.
  useEffect(() => {
    if (entry?.title && !title) setTitle(entry.title)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.title])

  if (!entry || !parent) return null

  const save = (rating: number | null) => {
    lib.upsertEntry({ ...entry, title: title.trim(), rating, provisional: false, tier: rating != null ? tierForScore(rating) : null })
    onClose()
  }

  return (
    <Modal open onClose={onClose} title="Rate episode">
      <div className="mb-4 flex items-center gap-3">
        <CoverArt item={parent} className="w-12 shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-xs uppercase tracking-wide text-zinc-500">{parent.title}</p>
          <p className="truncate font-semibold">{entryLabel(entry, parent.category)}</p>
        </div>
      </div>
      <input className="field mb-4" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Episode title (optional)" />

      <div className="flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => {
          const fill = Math.max(0, Math.min(1, value - (n - 1)))
          return (
            <div key={n} className="relative h-11 w-11">
              <Star className="absolute inset-0 h-11 w-11 text-zinc-700" />
              <div className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className="h-11 w-11 fill-amber-400 text-amber-400" />
              </div>
              {/* left half = n - 0.5, right half = n */}
              <button className="absolute inset-y-0 left-0 w-1/2" aria-label={`${n - 0.5} stars`} onClick={() => setValue(n - 0.5)} />
              <button className="absolute inset-y-0 right-0 w-1/2" aria-label={`${n} stars`} onClick={() => setValue(n)} />
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-center text-3xl font-bold tabular-nums">{value.toFixed(2)}</p>
      <input
        type="range"
        min={0}
        max={5}
        step={0.05}
        value={value}
        onChange={(e) => setValue(clampScore(Number(e.target.value)))}
        className="mt-2 w-full accent-violet-500"
        aria-label="Fine-tune rating"
      />
      <p className="mt-1 text-center text-[11px] text-zinc-500">Tap a star (left half for .5) or drag to fine-tune. The podcast's score is the average of its episodes.</p>

      <div className="mt-5 flex gap-2">
        {entry.rating != null ? (
          <button className="btn-ghost" onClick={() => save(null)}>
            Clear
          </button>
        ) : (
          <button className="btn-ghost" onClick={() => save(null)}>
            Skip
          </button>
        )}
        <div className="flex-1" />
        <button className="btn-primary" onClick={() => save(value)}>
          Save {value.toFixed(2)}
        </button>
      </div>
    </Modal>
  )
}
