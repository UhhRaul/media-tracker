import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, Trash2 } from 'lucide-react'
import type { Category, MediaItem, Status } from '../types'
import { CATEGORIES, CATEGORY_MAP, statusLabel } from '../lib/categories'
import { newId, todayISO } from '../lib/storage'
import { isSeriesCategory, poolEligible } from '../lib/ranking'
import { useLibrary } from '../store/LibraryContext'
import { CoverArt, Modal } from './ui'
import { LookupPicker } from './LookupPicker'
import { type LookupResult } from '../lib/lookup'

export function blankItem(category: Category = 'movie'): MediaItem {
  const now = new Date().toISOString()
  return {
    id: newId(),
    title: '',
    coverUrl: '',
    category,
    status: category === 'movie' ? 'planned' : 'in_progress',
    startDate: category === 'movie' ? null : todayISO(),
    completionDate: null,
    notes: '',
    rating: null,
    provisional: false,
    tier: null,
    progress: { current: null, total: null, season: null, unit: 'Level' },
    seriesEnded: false,
    rssUrl: '',
    meta: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }
}

const toNum = (v: string) => (v.trim() === '' ? null : Math.max(0, Number(v)))

export function LogMediaModal({
  open,
  editing,
  onClose,
  onSavedCompleted,
}: {
  open: boolean
  editing: MediaItem | null
  onClose: () => void
  /** called when the save should launch the ranking flow */
  onSavedCompleted: (id: string) => void
}) {
  const lib = useLibrary()
  const [draft, setDraft] = useState<MediaItem>(() => blankItem())
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [searchSignal, setSearchSignal] = useState(0)
  /** true once the user types in the title field (so editing an existing entry doesn't auto-search) */
  const [titleTyped, setTitleTyped] = useState(false)

  /** Fill the form from a looked-up result. Keeps anything the user already typed in notes/progress. */
  const applyLookup = (r: LookupResult) => {
    setTitleTyped(false)
    setDraft((d) => {
      const season = d.progress.season ?? 1
      const seasonEps = r.meta.seasons?.find((x) => x.n === season)?.episodes
      const total = seasonEps ?? r.total
      return {
        ...d,
        title: r.title || d.title,
        coverUrl: r.coverUrl || d.coverUrl,
        meta: r.meta,
        rssUrl: r.rssUrl || d.rssUrl,
        seriesEnded: r.seriesEnded ?? d.seriesEnded,
        progress: total != null ? { ...d.progress, total } : d.progress,
      }
    })
  }
  const isNew = !editing

  useEffect(() => {
    if (open) {
      setDraft(editing ? structuredClone(editing) : blankItem())
      setConfirmDelete(false)
      setStatusTouched(false)
      setTitleTyped(false)
    }
  }, [open, editing])

  const set = <K extends keyof MediaItem>(k: K, v: MediaItem[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const setP = <K extends keyof MediaItem['progress']>(k: K, v: MediaItem['progress'][K]) =>
    setDraft((d) => ({ ...d, progress: { ...d.progress, [k]: v } }))

  const [statusTouched, setStatusTouched] = useState(false)
  const changeCategory = (c: Category) =>
    setDraft((d) => {
      // New entry and status not picked yet → use the new category's default (movies start as Want to Watch).
      if (isNew && !statusTouched) {
        const b = blankItem(c)
        return { ...d, category: c, status: b.status, startDate: b.startDate }
      }
      return { ...d, category: c, status: !CATEGORY_MAP[c].statuses.includes(d.status) ? 'planned' : d.status }
    })

  const changeStatus = (s: Status) => {
    setStatusTouched(true)
    setDraft((d) => ({
      ...d,
      status: s,
      completionDate: s === 'completed' ? d.completionDate ?? todayISO() : d.completionDate,
      startDate: s === 'in_progress' ? d.startDate ?? todayISO() : d.startDate,
      progress: s === 'completed' && d.progress.total != null ? { ...d.progress, current: d.progress.total } : d.progress,
    }))
  }

  const save = () => {
    if (!draft.title.trim()) return
    const item: MediaItem = { ...draft, title: draft.title.trim(), coverUrl: draft.coverUrl.trim(), rssUrl: draft.rssUrl.trim() }
    lib.upsert(item)
    // Rank when it newly qualifies for its leaderboard (completed; series must also have ended).
    const becameRankable = poolEligible(item) && (isNew || !editing || !poolEligible(editing))
    onClose()
    if (becameRankable) onSavedCompleted(item.id)
  }

  const cfg = CATEGORY_MAP[draft.category]
  const series = isSeriesCategory(draft.category) ? draft.category : null
  const unitLabel = draft.category === 'game' ? draft.progress.unit : cfg.unit

  return (
    <Modal open={open} onClose={onClose} title={isNew ? 'Log Media' : 'Edit Entry'} wide>
      <div className="space-y-4">
        <div>
          <span className="label">Category</span>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {CATEGORIES.map((c) => {
              const Icon = c.icon
              const active = draft.category === c.key
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => changeCategory(c.key)}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium transition ${
                    active ? 'border-transparent text-white' : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                  style={active ? { background: `${c.color}33`, boxShadow: `inset 0 0 0 1px ${c.color}` } : undefined}
                >
                  <Icon className="h-4 w-4" />
                  {c.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex gap-4">
          <CoverArt item={{ ...draft, title: draft.title || 'Untitled' }} className="w-20 shrink-0 self-start" />
          <div className="flex-1 space-y-3">
            <Field label="Title">
              <input
                className="field"
                value={draft.title}
                onChange={(e) => {
                  set('title', e.target.value)
                  setTitleTyped(true)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    setTitleTyped(true)
                    setSearchSignal((n) => n + 1)
                  }
                }}
                placeholder={`${cfg.label} title`}
                autoFocus={isNew}
                enterKeyHint="search"
              />
            </Field>
            <Field label="Cover image URL (optional)">
              <input className="field" value={draft.coverUrl} onChange={(e) => set('coverUrl', e.target.value)} placeholder="https://…" inputMode="url" />
            </Field>
          </div>
        </div>

        <LookupPicker category={draft.category} query={draft.title} active={titleTyped} onPick={applyLookup} searchNow={searchSignal} />
        {!isNew && !titleTyped && !draft.meta && draft.title.trim() && (
          <button type="button" className="text-left text-xs text-green-300 hover:text-green-200" onClick={() => setTitleTyped(true)}>
            Find cover &amp; details for “{draft.title.trim()}”
          </button>
        )}

        {draft.meta && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-zinc-400">
                {[draft.meta.year, draft.meta.creator].filter(Boolean).join(' · ') || 'Details filled in'}
                {draft.meta.seasons?.length ? ` · ${draft.meta.seasons.length} season${draft.meta.seasons.length === 1 ? '' : 's'}` : ''}
              </span>
              <div className="flex-1" />
              {draft.meta.url && (
                <a href={draft.meta.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-green-300 hover:text-green-200">
                  View <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button type="button" className="text-zinc-500 hover:text-zinc-200" onClick={() => set('meta', null)}>
                Clear
              </button>
            </div>
            {draft.meta.description && <p className="mt-1.5 line-clamp-3 text-zinc-500">{draft.meta.description}</p>}
          </div>
        )}

        <Field label="Status">
          <div className="flex flex-wrap gap-1.5">
            {cfg.statuses.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => changeStatus(s)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  draft.status === s ? 'bg-green-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 hover:text-zinc-200'
                }`}
              >
                {statusLabel(draft.category, s)}
              </button>
            ))}
          </div>
        </Field>

        {series && (
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium">Series has ended</span>
              <span className="block text-xs text-zinc-500">No more {series === 'tv' ? 'episodes' : 'issues'} coming. Required to join the {cfg.plural} rankings.</span>
            </span>
            <input
              type="checkbox"
              checked={draft.seriesEnded}
              onChange={(e) => set('seriesEnded', e.target.checked)}
              className="h-5 w-5 shrink-0 accent-green-500"
            />
          </label>
        )}

        {draft.category !== 'movie' && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="label mb-0">Progress</span>
              {draft.category === 'game' && (
                <div className="flex rounded-lg bg-zinc-800 p-0.5 text-xs">
                  {(['Chapter', 'Level'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setP('unit', u)}
                      className={`rounded-md px-2.5 py-1 ${draft.progress.unit === u ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-400'}`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className={`grid gap-2 ${draft.category === 'tv' ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {draft.category === 'tv' && (
                <Field label="Current Season">
                  <NumInput
                    value={draft.progress.season}
                    onChange={(v) => {
                      setP('season', v)
                      const known = draft.meta?.seasons?.find((x) => x.n === v)?.episodes
                      if (known) setP('total', known)
                    }}
                  />
                </Field>
              )}
              <Field label={draft.category === 'podcast' ? 'Episodes Listened' : `Current ${unitLabel}`}>
                <NumInput value={draft.progress.current} onChange={(v) => setP('current', v)} />
              </Field>
              <Field label={draft.category === 'tv' || draft.category === 'podcast' ? 'Total Episodes' : `Total ${unitLabel}s`}>
                <NumInput value={draft.progress.total} onChange={(v) => setP('total', v)} />
              </Field>
            </div>
            {draft.category === 'podcast' && (
              <div className="mt-2">
                <Field label="RSS Feed URL (optional)">
                  <input className="field" value={draft.rssUrl} onChange={(e) => set('rssUrl', e.target.value)} placeholder="https://feeds…" inputMode="url" />
                </Field>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {draft.category !== 'movie' && (
            <Field label="Start date">
              <input type="date" className="field" value={draft.startDate ?? ''} onChange={(e) => set('startDate', e.target.value || null)} />
            </Field>
          )}
          <Field label="Completion date">
            <input type="date" className="field" value={draft.completionDate ?? ''} onChange={(e) => set('completionDate', e.target.value || null)} />
          </Field>
        </div>

        <Field label="Notes">
          <textarea className="field min-h-20" value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Thoughts, favorite moments, who recommended it…" />
        </Field>

        {poolEligible(draft) && (isNew || !editing || !poolEligible(editing)) && (
          <p className="rounded-lg bg-green-500/10 px-3 py-2 text-xs text-green-200">Saving will open the ranking prompt.</p>
        )}
        {series && draft.status === 'completed' && !draft.seriesEnded && (
          <p className="rounded-lg bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            Marked as caught up. It joins the {cfg.plural} rankings once you mark the series as ended. Until then, rank {series === 'tv' ? 'episodes' : 'issues'} from its {series === 'tv' ? 'Episodes' : 'Issues'} page.
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          {!isNew &&
            (confirmDelete ? (
              <button
                className="btn-danger"
                onClick={() => {
                  lib.remove(draft.id)
                  onClose()
                }}
              >
                <Trash2 className="h-4 w-4" /> Confirm delete
              </button>
            ) : (
              <button className="btn-danger" onClick={() => setConfirmDelete(true)} aria-label="Delete">
                <Trash2 className="h-4 w-4" />
              </button>
            ))}
          <div className="flex-1" />
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save} disabled={!draft.title.trim()}>
            {isNew ? 'Add to library' : 'Save'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

function NumInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return <input type="number" min={0} inputMode="numeric" className="field tabular-nums" value={value ?? ''} onChange={(e) => onChange(toNum(e.target.value))} />
}
