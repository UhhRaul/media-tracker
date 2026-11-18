import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Scale, SkipForward, Star } from 'lucide-react'
import type { RankTarget, Tier } from '../types'
import { TIERS } from '../lib/categories'
import { answer, finish, isDone, pivotIndex, skipPlacement, startSearch, tiePlacement, type Placement, type SearchState } from '../lib/ranking'
import { useLibrary } from '../store/LibraryContext'
import { resolveTarget, type RankableRow, type Resolved } from '../store/targets'
import { CoverArt, Modal } from './ui'

type Stage =
  | { kind: 'tier' }
  | { kind: 'compare'; tier: Tier; history: SearchState<RankableRow>[]; state: SearchState<RankableRow> }
  | { kind: 'done'; score: number | null; provisional: boolean; pivotWasProvisional: string | null }

const sameTarget = (a: RankTarget, b: RankTarget) => a.kind === b.kind && a.id === b.id

export function RankModal({ queue, onClose }: { queue: RankTarget[]; onClose: () => void }) {
  const lib = useLibrary()
  const [targets, setTargets] = useState(queue)
  const [index, setIndex] = useState(0)
  const [stage, setStage] = useState<Stage>({ kind: 'tier' })

  useEffect(() => {
    setTargets(queue)
    setIndex(0)
    setAutoIndex(-1)
    setStage({ kind: 'tier' })
  }, [queue])

  const current = targets[index]
  const r = useMemo(() => (current ? resolveTarget(lib, current) : null), [lib, current])
  const open = queue.length > 0

  // Bulk/binge ranking: a target can arrive with its tier already chosen — skip straight to comparisons
  // (once per target, so "Back" from the first comparison still reaches the tier screen).
  const [autoIndex, setAutoIndex] = useState(-1)
  useEffect(() => {
    if (!open || !r || !current?.tier || stage.kind !== 'tier' || autoIndex === index) return
    setAutoIndex(index)
    const tier = current.tier
    const s = startSearch(r.pool, r.self.id, tier)
    if (isDone(s)) {
      const p = finish(s, tier)
      lib.applyPlacement({ target: r.target, score: p.score, tier, provisional: false, rebalanced: p.rebalanced })
      setStage({ kind: 'done', score: p.score, provisional: false, pivotWasProvisional: null })
    } else setStage({ kind: 'compare', tier, history: [], state: s })
  }, [open, r, current, stage.kind, autoIndex, index, lib])

  // If the current target vanished (deleted), move on.
  useEffect(() => {
    if (open && current && !r && index < targets.length - 1) setIndex((i) => i + 1)
  }, [open, current, r, index, targets.length])

  if (!open || !r) return null

  const commit = (tier: Tier | null, p: Placement | null, provisional: boolean, pivotWasProvisional: string | null = null) => {
    lib.applyPlacement({ target: r.target, score: p?.score ?? null, tier, provisional, rebalanced: p?.rebalanced })
    setStage({ kind: 'done', score: p?.score ?? null, provisional, pivotWasProvisional })
  }

  const pickTier = (tier: Tier) => {
    const s = startSearch(r.pool, r.self.id, tier)
    if (isDone(s)) commit(tier, finish(s, tier), false)
    else setStage({ kind: 'compare', tier, history: [], state: s })
  }

  const next = () => {
    if (index < targets.length - 1) {
      setIndex(index + 1)
      setStage({ kind: 'tier' })
    } else onClose()
  }

  const title = targets.length > 1 ? `Rank · ${index + 1} of ${targets.length}` : `Rank this ${r.noun}`

  return (
    <Modal open onClose={onClose} title={title} wide>
      {stage.kind === 'tier' && <TierStage r={r} onPick={pickTier} onSkip={() => commit(null, null, false)} />}

      {stage.kind === 'compare' && (
        <CompareStage
          r={r}
          stage={stage}
          onAnswer={(better) => {
            const s2 = answer(stage.state, better)
            const pivot = stage.state.list[pivotIndex(stage.state)]
            if (isDone(s2)) commit(stage.tier, finish(s2, stage.tier), false, stage.state.comparisons === 0 && pivot.provisional ? pivot.id : null)
            else setStage({ ...stage, history: [...stage.history, stage.state], state: s2 })
          }}
          onBack={() => {
            if (stage.history.length === 0) setStage({ kind: 'tier' })
            else setStage({ ...stage, state: stage.history[stage.history.length - 1], history: stage.history.slice(0, -1) })
          }}
          onTie={() => commit(stage.tier, tiePlacement(stage.state), false)}
          onSkip={() => commit(stage.tier, skipPlacement(stage.state, stage.tier), true)}
        />
      )}

      {stage.kind === 'done' && (
        <DoneStage
          r={r}
          stage={stage}
          hasNext={index < targets.length - 1}
          onNext={next}
          onRankAlso={(id) => {
            const also: RankTarget = { kind: r.target.kind, id }
            const rest = targets.slice(index + 1).filter((x) => !sameTarget(x, also))
            setTargets([...targets.slice(0, index + 1), also, ...rest])
            setIndex(index + 1)
            setStage({ kind: 'tier' })
          }}
          onClose={onClose}
        />
      )}
    </Modal>
  )
}

function Header({ r, line }: { r: Resolved; line: string }) {
  return (
    <div className="mb-5 flex items-center gap-4">
      <CoverArt item={r.coverFor(r.self.id)} className="w-16 shrink-0" />
      <div className="min-w-0">
        <p className="truncate text-xs font-medium uppercase tracking-wide text-zinc-500">{r.subtitle}</p>
        <p className="mt-0.5 truncate text-lg font-semibold">{r.title}</p>
        <p className="text-sm text-zinc-400">{line}</p>
      </div>
    </div>
  )
}

function TierStage({ r, onPick, onSkip }: { r: Resolved; onPick: (t: Tier) => void; onSkip: () => void }) {
  return (
    <div>
      <Header r={r} line={`How was this ${r.noun} overall?`} />
      {r.hint && <p className="-mt-2 mb-4 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300">{r.hint}</p>}
      <div className="grid grid-cols-2 gap-2.5">
        {TIERS.map((t) => (
          <button
            key={t.key}
            onClick={() => onPick(t.key)}
            className={`group rounded-xl border px-4 py-4 text-left transition hover:border-violet-500 hover:bg-violet-500/10 ${
              r.self.tier === t.key ? 'border-violet-500/60 bg-violet-500/5' : 'border-zinc-800 bg-zinc-900'
            }`}
          >
            <span className="text-2xl">{t.emoji}</span>
            <p className="mt-1 font-semibold">{t.label}</p>
            <p className="text-xs tabular-nums text-zinc-500">{t.hint}</p>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-[11px] text-zinc-500">Compared only against {r.poolLabel}.</p>
      <button onClick={onSkip} className="btn-ghost mt-3 w-full">
        <SkipForward className="h-4 w-4" /> Skip for now (leave unranked)
      </button>
    </div>
  )
}

function CompareStage({
  r,
  stage,
  onAnswer,
  onBack,
  onTie,
  onSkip,
}: {
  r: Resolved
  stage: Extract<Stage, { kind: 'compare' }>
  onAnswer: (newIsBetter: boolean) => void
  onBack: () => void
  onTie: () => void
  onSkip: () => void
}) {
  const s = stage.state
  const pivot = s.list[pivotIndex(s)]
  const remaining = Math.max(1, Math.ceil(Math.log2(s.hi - s.lo + 1)))
  return (
    <div>
      <p className="text-center text-lg font-semibold">Which did you enjoy more?</p>
      <p className="mb-5 text-center text-xs text-zinc-500">
        Comparison {s.comparisons + 1} · about {remaining} to go
        {pivot.provisional && ' · this one is still provisional'}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Choice r={r} row={r.self} tag="New" onClick={() => onAnswer(true)} />
        <Choice r={r} row={pivot} tag={`★ ${pivot.rating!.toFixed(2)}${pivot.provisional ? ' ~' : ''}`} onClick={() => onAnswer(false)} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button onClick={onBack} className="btn-ghost">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <button onClick={onTie} className="btn-ghost">
          <Scale className="h-4 w-4" /> Tie
        </button>
        <button onClick={onSkip} className="btn-ghost">
          <SkipForward className="h-4 w-4" /> Skip
        </button>
      </div>
      <p className="mt-3 text-center text-[11px] text-zinc-500">"Tie" shares the other one's score. "Skip" saves a rough score and keeps it in the unranked list.</p>
    </div>
  )
}

function Choice({ r, row, tag, onClick }: { r: Resolved; row: RankableRow; tag: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col items-center rounded-2xl border border-zinc-800 bg-zinc-900 p-3 text-center transition hover:-translate-y-0.5 hover:border-violet-500 hover:bg-violet-500/10 active:scale-[0.98]"
    >
      <CoverArt item={r.coverFor(row.id)} className="w-full max-w-[150px]" />
      <span className="mt-2 rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">{tag}</span>
      <p className="mt-1 line-clamp-2 text-sm font-semibold">{row.title}</p>
    </button>
  )
}

function DoneStage({
  r,
  stage,
  hasNext,
  onNext,
  onRankAlso,
  onClose,
}: {
  r: Resolved
  stage: Extract<Stage, { kind: 'done' }>
  hasNext: boolean
  onNext: () => void
  onRankAlso: (id: string) => void
  onClose: () => void
}) {
  const ranked = r.pool.filter((i) => i.rating != null).sort((a, b) => b.rating! - a.rating!)
  const position = ranked.findIndex((i) => i.id === r.self.id) + 1
  const peer = stage.pivotWasProvisional ? r.pool.find((p) => p.id === stage.pivotWasProvisional) : undefined

  return (
    <div className="text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/15 text-violet-300">
        <Check className="h-6 w-6" />
      </div>
      <p className="text-xs uppercase tracking-wide text-zinc-500">{r.subtitle}</p>
      <p className="text-lg font-semibold">{r.title}</p>
      {stage.score == null ? (
        <p className="mt-1 text-sm text-zinc-400">Left unranked for now.</p>
      ) : (
        <>
          <p className="mt-2 inline-flex items-center gap-1.5 text-3xl font-bold tabular-nums">
            <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
            {stage.score.toFixed(2)}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            #{position} of {ranked.length} {r.poolLabel}
            {stage.provisional && ' · provisional'}
          </p>
        </>
      )}
      {peer && peer.provisional && (
        <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-left text-sm">
          <p className="text-zinc-300">
            You also compared against <span className="font-semibold">{peer.title}</span>, which is still provisional.
          </p>
          <button onClick={() => onRankAlso(peer.id)} className="btn-ghost mt-2 w-full">
            Rank it now too
          </button>
        </div>
      )}
      <div className="mt-5 flex gap-2">
        {hasNext ? (
          <>
            <button onClick={onClose} className="btn-ghost flex-1">
              Stop here
            </button>
            <button onClick={onNext} className="btn-primary flex-1">
              Next
            </button>
          </>
        ) : (
          <button onClick={onClose} className="btn-primary w-full">
            Done
          </button>
        )}
      </div>
    </div>
  )
}
