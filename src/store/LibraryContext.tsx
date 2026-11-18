import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LibraryData, MediaItem, RankTarget, SubEntry, Tier } from '../types'
import { loadLibrary, saveLibrary } from '../lib/storage'
import { tierForScore } from '../lib/ranking'
import { syncPodcastRatings } from '../lib/series'

export interface PlacementInput {
  target: RankTarget
  score: number | null
  tier: Tier | null
  provisional: boolean
  /** other members of the same pool whose scores shifted (id → score) */
  rebalanced?: Map<string, number>
}

interface LibraryApi {
  items: MediaItem[]
  entries: SubEntry[]
  lastExportedAt: string | null
  saveOk: boolean
  upsert: (item: MediaItem) => void
  remove: (id: string) => void
  upsertEntry: (entry: SubEntry) => void
  upsertEntries: (entries: SubEntry[]) => void
  /** fill in looked-up titles, only where the entry has no title yet */
  setEntryTitles: (titles: Map<string, string>) => void
  removeEntry: (id: string) => void
  applyPlacement: (p: PlacementInput) => void
  setManualScore: (target: RankTarget, score: number) => void
  replaceAll: (items: MediaItem[], entries: SubEntry[]) => void
  markExported: () => void
  get: (id: string) => MediaItem | undefined
  getEntry: (id: string) => SubEntry | undefined
  entriesOf: (parentId: string) => SubEntry[]
}

const Ctx = createContext<LibraryApi | null>(null)
const stamp = () => new Date().toISOString()

type Scored = { id: string; rating: number | null; provisional: boolean; tier: Tier | null; updatedAt: string }
function place<T extends Scored>(list: T[], p: PlacementInput): T[] {
  return list.map((i) => {
    if (i.id === p.target.id) return { ...i, rating: p.score, tier: p.tier, provisional: p.score != null && p.provisional, updatedAt: stamp() }
    const moved = p.rebalanced?.get(i.id)
    return moved != null ? { ...i, rating: moved } : i
  })
}
function manual<T extends Scored>(list: T[], id: string, score: number): T[] {
  return list.map((i) => (i.id === id ? { ...i, rating: score, tier: tierForScore(score), provisional: false, updatedAt: stamp() } : i))
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [data, setRaw] = useState<LibraryData>(() => loadLibrary())
  // Every change passes through here so podcast scores always equal their episode average.
  const setData = useCallback((fn: LibraryData | ((d: LibraryData) => LibraryData)) => {
    setRaw((d) => {
      const n = typeof fn === 'function' ? fn(d) : fn
      const items = syncPodcastRatings(n.items, n.entries)
      return items === n.items ? n : { ...n, items }
    })
  }, [])
  const [saveOk, setSaveOk] = useState(true)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setSaveOk(saveLibrary(data))
  }, [data])

  // Keep tabs in sync if the library changes in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith('media-tracker')) setData(loadLibrary())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [setData])

  const upsert = useCallback((item: MediaItem) => {
    setData((d) => {
      const next = { ...item, updatedAt: stamp() }
      const exists = d.items.some((i) => i.id === item.id)
      return { ...d, items: exists ? d.items.map((i) => (i.id === item.id ? next : i)) : [next, ...d.items] }
    })
  }, [setData])

  const remove = useCallback((id: string) => {
    setData((d) => ({ ...d, items: d.items.filter((i) => i.id !== id), entries: d.entries.filter((e) => e.parentId !== id) }))
  }, [setData])

  const upsertEntry = useCallback((entry: SubEntry) => {
    setData((d) => {
      const next = { ...entry, updatedAt: stamp() }
      const exists = d.entries.some((e) => e.id === entry.id)
      return { ...d, entries: exists ? d.entries.map((e) => (e.id === entry.id ? next : e)) : [...d.entries, next] }
    })
  }, [setData])

  const upsertEntries = useCallback((list: SubEntry[]) => {
    setData((d) => {
      const byId = new Map(d.entries.map((e) => [e.id, e]))
      for (const e of list) byId.set(e.id, { ...e, updatedAt: stamp() })
      return { ...d, entries: [...byId.values()] }
    })
  }, [setData])

  const setEntryTitles = useCallback(
    (titles: Map<string, string>) => {
      if (!titles.size) return
      setData((d) => ({ ...d, entries: d.entries.map((e) => (!e.title && titles.get(e.id) ? { ...e, title: titles.get(e.id)! } : e)) }))
    },
    [setData],
  )

  const removeEntry = useCallback((id: string) => setData((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) })), [setData])

  const applyPlacement = useCallback((p: PlacementInput) => {
    setData((d) => (p.target.kind === 'item' ? { ...d, items: place(d.items, p) } : { ...d, entries: place(d.entries, p) }))
  }, [setData])

  const setManualScore = useCallback((target: RankTarget, score: number) => {
    setData((d) =>
      target.kind === 'item' ? { ...d, items: manual(d.items, target.id, score) } : { ...d, entries: manual(d.entries, target.id, score) },
    )
  }, [setData])

  const replaceAll = useCallback((items: MediaItem[], entries: SubEntry[]) => setData((d) => ({ ...d, items, entries })), [setData])
  const markExported = useCallback(() => setData((d) => ({ ...d, lastExportedAt: stamp() })), [setData])

  const api = useMemo<LibraryApi>(
    () => ({
      items: data.items,
      entries: data.entries,
      lastExportedAt: data.lastExportedAt,
      saveOk,
      upsert,
      remove,
      upsertEntry,
      upsertEntries,
      setEntryTitles,
      removeEntry,
      applyPlacement,
      setManualScore,
      replaceAll,
      markExported,
      get: (id) => data.items.find((i) => i.id === id),
      getEntry: (id) => data.entries.find((e) => e.id === id),
      entriesOf: (parentId) => data.entries.filter((e) => e.parentId === parentId),
    }),
    [data, saveOk, upsert, remove, upsertEntry, upsertEntries, setEntryTitles, removeEntry, applyPlacement, setManualScore, replaceAll, markExported],
  )

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useLibrary() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useLibrary must be used inside LibraryProvider')
  return v
}

/** UI-level actions shared across views (open modals). Provided by App. */
export interface UiApi {
  openLog: (item?: MediaItem) => void
  openRank: (targets: RankTarget[]) => void
  openScore: (target: RankTarget) => void
  openSeries: (itemId: string) => void
  /** direct 0–5 rating for a podcast episode */
  openRate: (entryId: string) => void
  /** log a run of episodes/issues at once (TV/comics) */
  openBinge: (itemId: string) => void
}
export const UiCtx = createContext<UiApi | null>(null)
export function useUi() {
  const v = useContext(UiCtx)
  if (!v) throw new Error('useUi must be used inside UiCtx')
  return v
}
