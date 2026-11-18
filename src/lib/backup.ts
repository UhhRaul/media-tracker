import type { MediaItem, SubEntry } from '../types'
import { normalizeAll } from './storage'

export const BACKUP_APP_ID = 'media-tracker'

export interface BackupFile {
  app: typeof BACKUP_APP_ID
  version: 1
  exportedAt: string
  itemCount: number
  items: MediaItem[]
  /** episodes / issues (added later; older backups may not have it) */
  entries: SubEntry[]
}

export function buildBackup(items: MediaItem[], entries: SubEntry[]): BackupFile {
  return { app: BACKUP_APP_ID, version: 1, exportedAt: new Date().toISOString(), itemCount: items.length, items, entries }
}

export function backupFileName() {
  const d = new Date()
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `media-tracker-backup-${stamp}.json`
}

type HostDownloads = { save: (o: { filename: string; data: string }) => Promise<unknown> }
type HostClaude = { use: (name: string) => Promise<unknown> }

/**
 * Save a JSON file. When hosted as a claude.ai artifact, downloads go through the host's
 * `downloads` capability (plain <a download> is blocked there); otherwise a normal browser download.
 * Returns false if the save was declined or blocked.
 */
export async function downloadJson(data: unknown, filename: string): Promise<boolean> {
  const text = JSON.stringify(data, null, 2)
  const host = (window as unknown as { claude?: HostClaude }).claude
  if (host?.use) {
    try {
      const downloads = (await host.use('downloads')) as HostDownloads | null
      if (downloads) {
        await downloads.save({ filename, data: text })
        return true
      }
    } catch {
      return false
    }
  }
  try {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return true
  } catch {
    return false
  }
}

export interface ParsedBackup {
  items: MediaItem[]
  entries: SubEntry[]
  skipped: number
  exportedAt: string | null
}

/** Accepts a backup file object or a bare array of items. Throws a readable Error if unusable. */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  const rawItems = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)
      ? (data as { items: unknown[] }).items
      : null
  if (!rawItems) throw new Error('No "items" list found in this file.')
  const rawEntries = !Array.isArray(data) && Array.isArray((data as { entries?: unknown }).entries) ? (data as { entries: unknown[] }).entries : []
  const { items, entries } = normalizeAll(rawItems, rawEntries)
  if (rawItems.length > 0 && items.length === 0) throw new Error('None of the entries in this file could be read.')
  const exportedAt = !Array.isArray(data) && typeof (data as { exportedAt?: unknown }).exportedAt === 'string'
    ? (data as { exportedAt: string }).exportedAt
    : null
  return { items, entries, skipped: rawItems.length - items.length, exportedAt }
}

/** Merge by id; whichever copy was updated more recently wins. */
export function mergeItems<T extends { id: string; updatedAt: string }>(current: T[], incoming: T[]): { items: T[]; added: number; updated: number } {
  const map = new Map(current.map((i) => [i.id, i]))
  let added = 0
  let updated = 0
  for (const inc of incoming) {
    const existing = map.get(inc.id)
    if (!existing) {
      map.set(inc.id, inc)
      added++
    } else if (inc.updatedAt > existing.updatedAt) {
      map.set(inc.id, inc)
      updated++
    }
  }
  return { items: [...map.values()], added, updated }
}
