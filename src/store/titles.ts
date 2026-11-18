import type { MediaItem, SubEntry } from '../types'
import { entryTitles } from '../lib/lookup'

/**
 * Fire-and-forget: look up titles for freshly logged episodes/issues and fill the blank ones.
 * Silently does nothing for hand-entered series or when lookups aren't available.
 */
export async function fillEntryTitles(item: MediaItem, entries: SubEntry[], setEntryTitles: (t: Map<string, string>) => void) {
  const blank = entries.filter((e) => !e.title)
  if (!blank.length || (!item.meta && !item.rssUrl)) return
  const out = new Map<string, string>()
  const seasons = [...new Set(blank.map((e) => e.season))]
  for (const season of seasons) {
    const titles = await entryTitles(item.category, item.meta, { season, rssUrl: item.rssUrl })
    for (const e of blank) if (e.season === season && titles.get(e.number)) out.set(e.id, titles.get(e.number)!)
  }
  setEntryTitles(out)
}
