export type RangeKey = 'month' | 'quarter' | 'year' | 'all'

export const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'month', label: 'This Month' },
  { key: 'quarter', label: 'This Quarter' },
  { key: 'year', label: 'This Year' },
  { key: 'all', label: 'All Time' },
]

/** Inclusive start date (YYYY-MM-DD) for a range, or null for all time. */
export function rangeStart(key: RangeKey, now = new Date()): string | null {
  const y = now.getFullYear()
  const m = now.getMonth()
  const fmt = (yy: number, mm: number) => `${yy}-${String(mm + 1).padStart(2, '0')}-01`
  switch (key) {
    case 'month':
      return fmt(y, m)
    case 'quarter':
      return fmt(y, Math.floor(m / 3) * 3)
    case 'year':
      return `${y}-01-01`
    case 'all':
      return null
  }
}

export function inRange(date: string | null, key: RangeKey): boolean {
  if (key === 'all') return true
  if (!date) return false
  return date >= rangeStart(key)!
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-11-18" → "November 2026" */
export function monthYearLabel(date: string): string {
  const [y, m] = date.split('-')
  return `${MONTHS[Number(m) - 1]} ${y}`
}

/** "2026-11-18" → "Nov 18, 2026" */
export function shortDate(date: string | null): string {
  if (!date) return '—'
  const [y, m, d] = date.split('-')
  return `${MONTHS[Number(m) - 1].slice(0, 3)} ${Number(d)}, ${y}`
}
