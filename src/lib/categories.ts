import { BookOpen, BookImage, Film, Gamepad2, Podcast, Tv, type LucideIcon } from 'lucide-react'
import type { Category, MediaItem, Status, SubEntry, Tier } from '../types'

export interface CategoryConfig {
  key: Category
  label: string
  plural: string
  icon: LucideIcon
  /** Chart color (validated for the dark surface, fixed order) */
  color: string
  /** Tailwind classes for badges */
  badge: string
  statuses: Status[]
  plannedLabel: string
  inProgressLabel: string
  /** Progress unit name, e.g. "Chapter" (games use the per-item toggle) */
  unit: string | null
}

export const CATEGORIES: CategoryConfig[] = [
  { key: 'movie', label: 'Movie', plural: 'Movies', icon: Film, color: '#3987e5', badge: 'bg-[#3987e5]/15 text-[var(--cat-movie)] ring-[#3987e5]/30', statuses: ['planned', 'completed', 'dropped'], plannedLabel: 'Want to Watch', inProgressLabel: 'Watching', unit: null },
  { key: 'tv', label: 'TV Show', plural: 'TV Shows', icon: Tv, color: '#d95926', badge: 'bg-[#d95926]/15 text-[var(--cat-tv)] ring-[#d95926]/30', statuses: ['planned', 'in_progress', 'completed', 'dropped'], plannedLabel: 'Want to Watch', inProgressLabel: 'Watching', unit: 'Episode' },
  { key: 'book', label: 'Book', plural: 'Books', icon: BookOpen, color: '#199e70', badge: 'bg-[#199e70]/15 text-[var(--cat-book)] ring-[#199e70]/30', statuses: ['planned', 'in_progress', 'completed', 'dropped'], plannedLabel: 'Want to Read', inProgressLabel: 'Reading', unit: 'Chapter' },
  { key: 'comic', label: 'Comic', plural: 'Comics', icon: BookImage, color: '#c98500', badge: 'bg-[#c98500]/15 text-[var(--cat-comic)] ring-[#c98500]/30', statuses: ['planned', 'in_progress', 'completed', 'dropped'], plannedLabel: 'Want to Read', inProgressLabel: 'Reading', unit: 'Issue' },
  { key: 'game', label: 'Game', plural: 'Games', icon: Gamepad2, color: '#d55181', badge: 'bg-[#d55181]/15 text-[var(--cat-game)] ring-[#d55181]/30', statuses: ['planned', 'in_progress', 'completed', 'dropped'], plannedLabel: 'Want to Play', inProgressLabel: 'Playing', unit: 'Level' },
  { key: 'podcast', label: 'Podcast', plural: 'Podcasts', icon: Podcast, color: '#9085e9', badge: 'bg-[#9085e9]/15 text-[var(--cat-podcast)] ring-[#9085e9]/30', statuses: ['planned', 'in_progress', 'completed', 'dropped'], plannedLabel: 'Want to Listen', inProgressLabel: 'Listening', unit: 'Episode' },
]

export const CATEGORY_MAP: Record<Category, CategoryConfig> = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c]),
) as Record<Category, CategoryConfig>

export function statusLabel(category: Category, status: Status): string {
  const c = CATEGORY_MAP[category]
  switch (status) {
    case 'planned':
      return c.plannedLabel
    case 'in_progress':
      return c.inProgressLabel
    case 'completed':
      return 'Completed'
    case 'dropped':
      return 'Dropped'
  }
}

export const TIERS: { key: Tier; label: string; hint: string; emoji: string }[] = [
  { key: 'great', label: 'Great', hint: '4.00 – 5.00', emoji: '🤩' },
  { key: 'good', label: 'Good', hint: '3.00 – 3.99', emoji: '🙂' },
  { key: 'fine', label: 'Fine', hint: '2.00 – 2.99', emoji: '😐' },
  { key: 'bad', label: 'Bad', hint: '0.00 – 1.99', emoji: '👎' },
]

/** Human-readable progress line, e.g. "S2 · Ep 5 / 10" or "Level 14 / 30". Null if nothing to show. */
export function progressText(item: MediaItem): string | null {
  const { current, total, season, unit } = item.progress
  const frac = (n: number | null, t: number | null) => `${n ?? 0}${t ? ` / ${t}` : ''}`
  switch (item.category) {
    case 'movie':
      return null
    case 'tv':
      if (season == null && current == null && total == null) return null
      return `S${season ?? 1} · Ep ${frac(current, total)}`
    case 'game':
      if (current == null && total == null) return null
      return `${unit} ${frac(current, total)}`
    case 'podcast':
      if (current == null && total == null) return null
      return `${frac(current, total)} episodes`
    default:
      if (current == null && total == null) return null
      return `${CATEGORY_MAP[item.category].unit} ${frac(current, total)}`
  }
}

export function progressPct(item: MediaItem): number | null {
  const { current, total } = item.progress
  if (!total || current == null) return null
  return Math.max(0, Math.min(100, (current / total) * 100))
}

/** "S2E5 · Title" for TV, "#12 · Title" for comics */
export function entryCode(entry: Pick<SubEntry, 'season' | 'number'>, category: Category): string {
  return category === 'tv' ? `S${entry.season ?? 1}E${entry.number}` : `#${entry.number}`
}
export function entryLabel(entry: Pick<SubEntry, 'season' | 'number' | 'title'>, category: Category): string {
  const code = entryCode(entry, category)
  return entry.title ? `${code} · ${entry.title}` : code
}
export const entryNoun = (category: Category) => (category === 'comic' ? 'issue' : 'episode')

/** Lower-case noun for prompts: "movie", "show", "book"… */
export const itemNoun = (category: Category) => (category === 'tv' ? 'show' : CATEGORY_MAP[category].label.toLowerCase())
