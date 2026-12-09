import type { Category, MediaItem, Status, SubEntry } from '../types'
import { newId } from './storage'
import { tierForScore } from './ranking'
import { syncPodcastRatings } from './series'

type Row = {
  title: string
  category: Category
  status: Status
  rating?: number
  completedAgo?: number
  progress?: Partial<MediaItem['progress']>
  ended?: boolean
  /** [season, number, title, rating] for episodes/issues */
  eps?: [number | null, number, string, number | null][]
}

/** Small demo library so the app can be explored before real data goes in. */
export function sampleLibrary(): { items: MediaItem[]; entries: SubEntry[] } {
  const now = new Date()
  const daysAgo = (n: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() - n)
    return d.toISOString().slice(0, 10)
  }
  const rows: Row[] = [
    { title: 'Dune: Part Two', category: 'movie', status: 'completed', rating: 4.6, completedAgo: 5 },
    { title: 'The Grand Budapest Hotel', category: 'movie', status: 'completed', rating: 4.2, completedAgo: 40 },
    { title: 'Tenet', category: 'movie', status: 'completed', rating: 3.1, completedAgo: 70 },
    { title: 'Arrival', category: 'movie', status: 'planned' },
    {
      title: 'Severance', category: 'tv', status: 'in_progress', progress: { season: 2, current: 3, total: 10 },
      eps: [[2, 1, 'Hello, Ms. Cobel', 4.3], [2, 2, 'Goodbye, Mrs. Selvig', 3.6], [2, 3, 'Who Is Alive?', null]],
    },
    {
      title: 'The Bear', category: 'tv', status: 'completed', completedAgo: 25, progress: { season: 3, current: 10, total: 10 },
      eps: [[3, 1, 'Tomorrow', 4.1], [3, 2, 'Next', 3.4], [3, 3, 'Doors', 3.0]],
    },
    { title: 'Breaking Bad', category: 'tv', status: 'completed', rating: 4.9, completedAgo: 150, ended: true, progress: { season: 5, current: 16, total: 16 } },
    { title: 'Project Hail Mary', category: 'book', status: 'completed', rating: 4.8, completedAgo: 12, progress: { current: 33, total: 33 } },
    { title: 'The Way of Kings', category: 'book', status: 'in_progress', progress: { current: 41, total: 88 } },
    {
      title: 'Saga', category: 'comic', status: 'in_progress', progress: { current: 3, total: 66 },
      eps: [[null, 1, 'Chapter One', 4.4], [null, 2, 'Chapter Two', 3.8], [null, 3, 'Chapter Three', 4.0]],
    },
    { title: 'Hades II', category: 'game', status: 'in_progress', progress: { current: 14, total: 30, unit: 'Level' } },
    { title: 'Elden Ring', category: 'game', status: 'completed', rating: 4.7, completedAgo: 120, progress: { current: 6, total: 6, unit: 'Chapter' } },
    { title: 'Hollow Knight', category: 'game', status: 'completed', rating: 3.9, completedAgo: 200 },
    {
      title: 'Hardcore History', category: 'podcast', status: 'in_progress', progress: { current: 3, total: 72 },
      eps: [[null, 1, 'Blueprint for Armageddon I', 4.5], [null, 2, 'Blueprint for Armageddon II', 4.25], [null, 3, 'Blueprint for Armageddon III', null]],
    },
    {
      title: 'Serial (Season 1)', category: 'podcast', status: 'completed', completedAgo: 60, progress: { current: 3, total: 12 },
      eps: [[null, 1, 'The Alibi', 4], [null, 2, 'The Breakup', 3.5], [null, 3, 'Leakin Park', 3.75]],
    },
  ]
  const items: MediaItem[] = []
  const entries: SubEntry[] = []
  rows.forEach((r, i) => {
    const stamp = new Date(now.getTime() - i * 60_000).toISOString()
    const rating = r.rating ?? null
    const id = newId()
    items.push({
      id,
      title: r.title,
      coverUrl: '',
      category: r.category,
      status: r.status,
      startDate: r.status === 'planned' ? null : daysAgo((r.completedAgo ?? 0) + 20),
      completionDate: r.completedAgo != null ? daysAgo(r.completedAgo) : null,
      notes: '',
      rating,
      provisional: false,
      tier: rating != null ? tierForScore(rating) : null,
      progress: { current: null, total: null, season: null, unit: 'Level', ...r.progress },
      seriesEnded: r.ended ?? false,
      rssUrl: '',
      meta: null,
      createdAt: stamp,
      updatedAt: stamp,
      deletedAt: null,
    })
    r.eps?.forEach(([season, number, title, score], k) => {
      entries.push({
        id: newId(),
        parentId: id,
        season,
        number,
        title,
        rating: score,
        provisional: false,
        tier: score != null ? tierForScore(score) : null,
        date: daysAgo(30 - k * 7),
        notes: '',
        createdAt: stamp,
        updatedAt: stamp,
        deletedAt: null,
      })
    })
  })
  return { items: syncPodcastRatings(items, entries), entries }
}
