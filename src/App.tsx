import { useCallback, useMemo, useState } from 'react'
import { ChartPie, DatabaseBackup, Hourglass, Library as LibraryIcon, MonitorSmartphone, Moon, Plus, Sun, Trophy, type LucideIcon } from 'lucide-react'
import type { MediaItem, RankTarget, View } from './types'
import { LibraryProvider, UiCtx, useLibrary, type UiApi } from './store/LibraryContext'
import { SyncProvider } from './store/SyncContext'
import { unrankedQueue } from './lib/ranking'
import { sampleLibrary } from './lib/sample'
import { useTheme } from './lib/theme'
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
      <WormPathBackdrop />
      {/* Charcoal brand header (same in both themes), full width like projectworms.com */}
      <header className="sticky top-0 z-30 border-b border-chrome-line bg-chrome/95 pt-[env(safe-area-inset-top)] text-cream backdrop-blur-lg">
        <div className="mx-auto max-w-5xl">
          <div className="flex h-16 items-center gap-3 px-4">
            <div className="flex items-center gap-2.5">
              <WormholeLogo className="h-9 w-9" />
              <span className="font-display text-xl font-extrabold leading-none tracking-tight">
                <span className="sm:hidden">{current.label}</span>
                <span className="hidden sm:inline">
                  Worm<span className="text-[#4ade80]">hole</span>
                </span>
              </span>
            </div>
            <nav className="ml-4 hidden flex-1 gap-1 sm:flex">
              {TABS.map((t) => (
                <TabButton key={t.key} tab={t} active={view === t.key} onClick={() => setView(t.key)} badge={t.key === 'rankings' ? queueCount : 0} />
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <ThemeButton />
              <button className="btn-primary hidden sm:inline-flex" onClick={() => ui.openLog()}>
                <Plus className="h-4 w-4" /> Log Media
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="relative z-[1] mx-auto min-h-screen max-w-5xl pb-28 sm:pb-12">
        <main className="px-4 pt-6">
          <div className="mb-5 hidden sm:block">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{current.label}</h1>
            <span className="worm-divider mt-1" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>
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
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-green-500 text-ink shadow-lg shadow-green-900/40 transition active:scale-95 sm:hidden"
          aria-label="Log Media"
        >
          <Plus className="h-6 w-6" />
        </button>
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-chrome-line bg-chrome/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg sm:hidden">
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
              <button key={t.key} onClick={() => setView(t.key)} className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${active ? 'text-[#86efac]' : 'text-cream/55'}`}>
                <Icon className="h-5 w-5" />
                {t.short}
                {t.key === 'rankings' && queueCount > 0 && (
                  <span className="absolute right-[calc(50%-18px)] top-1.5 min-w-4 rounded-full bg-green-500 px-1 text-[9px] font-bold leading-4 text-ink">{queueCount}</span>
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
      className={`relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition ${
        active ? 'bg-white/10 text-cream' : 'text-cream/60 hover:text-cream'
      }`}
    >
      <Icon className="h-4 w-4" />
      <span className="hidden xl:inline">{tab.label}</span>
      {active && <TabWorm className="absolute -bottom-2.5 left-1/2 -translate-x-1/2" />}
      <span className="xl:hidden">{tab.short}</span>
      {badge > 0 && <span className="rounded-full bg-green-500 px-1.5 text-[10px] font-bold leading-4 text-ink">{badge}</span>}
    </button>
  )
}

const THEME_LABEL = { system: 'Theme: follows device', dark: 'Theme: dark', light: 'Theme: light' } as const

/** Cycles device → dark → light. Sits in the charcoal header, so its colors are fixed. */
function ThemeButton() {
  const { pref, cycle } = useTheme()
  const Icon = pref === 'dark' ? Moon : pref === 'light' ? Sun : MonitorSmartphone
  return (
    <button onClick={cycle} className="rounded-full p-2 text-cream/70 transition hover:bg-white/10 hover:text-cream" aria-label={`${THEME_LABEL[pref]}. Tap to change.`} title={THEME_LABEL[pref]}>
      <Icon className="h-5 w-5" />
    </button>
  )
}

/** The brand's curved worm-path motif: one faint line behind the page, never over content. */
function WormPathBackdrop() {
  return (
    <svg className="worm-path-bg w-full" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden>
      <path d="M-30 170 C80 40 180 40 250 130 S420 230 520 100 S650 40 690 100" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d="M-10 205 C110 85 190 95 265 160 S430 245 555 130" fill="none" stroke="#4C8C7A" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
