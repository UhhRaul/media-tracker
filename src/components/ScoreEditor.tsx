import { useEffect, useMemo, useState } from 'react'
import { RotateCcw, Star } from 'lucide-react'
import type { RankTarget } from '../types'
import { clampScore } from '../lib/ranking'
import { useLibrary, useUi } from '../store/LibraryContext'
import { resolveTarget } from '../store/targets'
import { Modal } from './ui'

export function ScoreEditor({ target, onClose }: { target: RankTarget | null; onClose: () => void }) {
  const lib = useLibrary()
  const ui = useUi()
  const [text, setText] = useState('')
  const r = useMemo(() => (target ? resolveTarget(lib, target) : null), [lib, target])

  useEffect(() => {
    if (target) {
      const res = resolveTarget(lib, target)
      setText(res?.self.rating != null ? res.self.rating.toFixed(2) : '3.00')
    }
    // only when a new target opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  const value = clampScore(Number(text))
  const preview = useMemo(() => {
    if (!r) return null
    const others = r.pool.filter((i) => i.rating != null && i.id !== r.self.id).sort((a, b) => b.rating! - a.rating!)
    const pos = others.findIndex((o) => o.rating! < value)
    const slot = pos === -1 ? others.length : pos
    return { rank: slot + 1, total: others.length + 1, above: others[slot - 1], below: others[slot] }
  }, [r, value])

  if (!target || !r) return null

  return (
    <Modal open onClose={onClose} title="Fine-tune score">
      <p className="truncate font-semibold">{r.title}</p>
      <p className="mb-4 text-xs text-zinc-500">{r.subtitle}</p>
      <div className="flex items-center gap-3">
        <Star className="h-7 w-7 shrink-0 fill-amber-400 text-amber-400" />
        <input
          type="number"
          step={0.01}
          min={0}
          max={5}
          inputMode="decimal"
          className="field w-28 text-2xl font-bold tabular-nums"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => setText(value.toFixed(2))}
        />
        <span className="text-sm text-zinc-500">/ 5.00</span>
      </div>
      <input
        type="range"
        min={0}
        max={5}
        step={0.01}
        value={value}
        onChange={(e) => setText(Number(e.target.value).toFixed(2))}
        className="mt-4 w-full accent-violet-500"
        aria-label="Score"
      />
      {preview && (
        <div className="mt-3 rounded-lg bg-zinc-900 p-3 text-xs text-zinc-400">
          Would be <span className="font-semibold text-zinc-200">#{preview.rank}</span> of {preview.total} {r.poolLabel}
          {preview.above && (
            <div className="mt-1 truncate">
              ↑ {preview.above.title} ({preview.above.rating!.toFixed(2)})
            </div>
          )}
          {preview.below && (
            <div className="truncate">
              ↓ {preview.below.title} ({preview.below.rating!.toFixed(2)})
            </div>
          )}
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          className="btn-ghost"
          onClick={() => {
            onClose()
            ui.openRank([target])
          }}
        >
          <RotateCcw className="h-4 w-4" /> Re-rank
        </button>
        {r.self.rating != null && (
          <button
            className="btn-ghost"
            onClick={() => {
              lib.applyPlacement({ target, score: null, tier: null, provisional: false })
              onClose()
            }}
          >
            Clear
          </button>
        )}
        <div className="flex-1" />
        <button
          className="btn-primary"
          onClick={() => {
            lib.setManualScore(target, value)
            onClose()
          }}
        >
          Save {value.toFixed(2)}
        </button>
      </div>
    </Modal>
  )
}
