import { useCallback, useMemo, useState } from 'react'
import { ChartPie, DatabaseBackup, Hourglass, Library as LibraryIcon, Plus, Trophy, type LucideIcon } from 'lucide-react'
import type { MediaItem, RankTarget, View } from './types'
import { LibraryProvider, UiCtx, useLibrary, type UiApi } from './store/LibraryContext'
import { SyncProvider } from './store/SyncContext'
import { unrankedQueue } from './lib/ranking'
import { sampleLibrary } from './lib/sample'
import { LogMediaModal } from './components/LogMediaModal'
import { RankModal } from './components/RankModal'
import { ScoreEditor } from './components/ScoreEditor'
import { SeriesModal } from './components/SeriesModal'
import { EpisodeRater } from './components/EpisodeRater'
import { BingeModal } from './components/BingeModal'
import { TabWorm, WormholeLogo } from './components/worm'
import { InProgress } from './views/InProgress'
import { Library } from './views/Library'
import { Rankings } from './views/Rankings'
import { Stats } from './views/Stats'
import { Backup } from './views/Backup'

const TABS: { key: View; label: string; short: string; icon: LucideIcon }[] = [
  { key: 'progress', label: 'In Progress', short: 'Progress', icon: Hourglass },
  { key: 'library', label: 'Library', short: 'Library', icon: LibraryIcon },
  { key: 'rankings', label: 'Rankings', short: 'Rankings', icon: Trophy },
  { key: 'stats', label: 'Stats & Timeline', short: 'Stats', icon: ChartPie },
  { key: 'backup', label: 'Import / Export', short: 'Backup', icon: DatabaseBackup },
]

export default function App() {
  return (
    <LibraryProvider>
      <SyncProvider>
        <Shell />
      </SyncProvider>
    </LibraryProvider>
  )
}

function Shell() {
  const lib = useLibrary()
  const [view, setView] = useState<View>('progress')
  const [logOpen, setLogOpen] = useState(false)
  const [editing, setEditing] = useState<MediaItem | null>(null)
  const [rankQueue, setRankQueue] = useState<RankTarget[]>([])
  const [scoring, setScoring] = useState<RankTarget | null>(null)
  const [seriesId, setSeriesId] = useState<string | null>(null)
  const [ratingId, setRatingId] = useState<string | null>(null)
  const [bingeId, setBingeId] = useState<string | null>(null)

  const ui = useMemo<UiApi>(
    () => ({
      openLog: (item) => {
        setEditing(item ?? null)
        setLogOpen(true)
      },
      openRank: (targets) => setRankQueue([...targets]),
      openScore: (target) => setScoring(target),
      openSeries: (id) => setSeriesId(id),
      openRate: (id) => setRatingId(id),
      openBinge: (id) => setBingeId(id),
    }),
    [],
  )
  const closeLog = useCallback(() => setLogOpen(false), [])
  const closeRank = useCallback(() => setRankQueue([]), [])
  const closeScore = useCallback(() => setScoring(null), [])
  const closeSeries = useCallback(() => setSeriesId(null), [])
  const closeRate = useCallback(() => setRatingId(null), [])
  const closeBinge = useCallback(() => setBingeId(null), [])

  const queueCount = useMemo(() => unrankedQueue(lib.items).length, [lib.items])
  const current = TABS.find((t) => t.key === view)!

  return (
    <UiCtx.Provider value={ui}>
      <div className="mx-auto min-h-screen max-w-5xl pb-28 sm:pb-12">
        <header className="sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] border-zinc-900 bg-zinc-950/85 backdrop-blur-lg">
          <div className="flex h-14 items-center gap-3 px-4">
            <div className="flex items-center gap-2">
              <WormholeLogo />
              <span className="font-semibold tracking-tight">
                <span className="sm:hidden">{current.label}</span>
                <span className="hidden sm:inline">Wormhole</span>
              </span>
            </div>
            <nav className="ml-4 hidden flex-1 gap-1 sm:flex">
              {TABS.map((t) => (
                <TabButton key={t.key} tab={t} active={view === t.key} onClick={() => setView(t.key)} badge={t.key === 'rankings' ? queueCount : 0} />
              ))}
            </nav>
            <div className="ml-auto hidden sm:block">
              <button className="btn-primary" onClick={() => ui.openLog()}>
                <Plus className="h-4 w-4" /> Log Media
              </button>
            </div>
          </div>
        </header>

        <main className="px-4 pt-5">
          <h1 className="mb-4 hidden text-2xl font-bold tracking-tight sm:block">{current.label}</h1>
          {lib.items.length === 0 && view !== 'backup' && (
            <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="font-semibold">Welcome to your media tracker</p>
                <p className="text-sm text-zinc-400">Start logging, or load a few sample entries to explore. You can clear them anytime under Import / Export.</p>
              </div>
              <button className="btn-ghost shrink-0" onClick={() => {
                const s = sampleLibrary()
                lib.replaceAll(s.items, s.entries)
              }}>
                Load sample data
              </button>
            </div>
          )}
          {view === 'progress' && <InProgress />}
          {view === 'library' && <Library />}
          {view === 'rankings' && <Rankings />}
          {view === 'stats' && <Stats />}
          {view === 'backup' && <Backup />}
        </main>

        {/* Mobile: floating log button + bottom tab bar */}
        <button
          onClick={() => ui.openLog()}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-green-500 text-zinc-950 shadow-lg shadow-green-900/50 transition active:scale-95 sm:hidden"
          aria-label="Log Media"
        >
          <Plus className="h-6 w-6" />
        </button>
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-zinc-900 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg sm:hidden">
          {/* selected-tab worm: slides to the active tab and does a little crawl */}
          <span
            className="pointer-events-none absolute -top-1 transition-[left] duration-500 ease-in-out"
            style={{ left: `calc(${TABS.findIndex((t) => t.key === view) * 20 + 10}% - 15px)` }}
            aria-hidden
          >
            <TabWorm key={view} />
          </span>
          {TABS.map((t) => {
            const Icon = t.icon
            const active = view === t.key
            return (
              <button key={t.key} onClick={() => setView(t.key)} className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${active ? 'text-green-300' : 'text-zinc-500'}`}>
                <Icon className="h-5 w-5" />
                {t.short}
                {t.key === 'rankings' && queueCount > 0 && (
                  <span className="absolute right-[calc(50%-18px)] top-1.5 min-w-4 rounded-full bg-green-500 px-1 text-[9px] font-bold leading-4 text-zinc-950">{queueCount}</span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Order matters: later modals stack above earlier ones (series → log/rank/score on top). */}
      <SeriesModal itemId={seriesId} onClose={closeSeries} />
      <LogMediaModal open={logOpen} editing={editing} onClose={closeLog} onSavedCompleted={(id) => ui.openRank([{ kind: 'item', id }])} />
      <BingeModal itemId={bingeId} onClose={closeBinge} />
      <RankModal queue={rankQueue} onClose={closeRank} />
      <ScoreEditor target={scoring} onClose={closeScore} />
      <EpisodeRater entryId={ratingId} onClose={closeRate} />
    </UiCtx.Provider>
  )
}

function TabButton({ tab, active, onClick, badge }: { tab: (typeof TABS)[0]; active: boolean; onClick: () => void; badge: number }) {
  const Icon = tab.icon
  return (
    <button
      onClick={onClick}
      className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
        active ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
      }`}
    >
      <Icon className="h-4 w-4" />
      <span className="hidden lg:inline">{tab.label}</span>
      {active && <TabWorm className="absolute -bottom-2.5 left-1/2 -translate-x-1/2" />}
      <span className="lg:hidden">{tab.short}</span>
      {badge > 0 && <span className="rounded-full bg-green-500 px-1.5 text-[10px] font-bold leading-4 text-zinc-950">{badge}</span>}
    </button>
  )
}
