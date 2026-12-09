import { useEffect, useState, type ReactNode } from 'react'
import { Star, X } from 'lucide-react'
import type { Category, MediaItem } from '../types'
import { CATEGORY_MAP } from '../lib/categories'
import { WormPeek } from './worm'
import { steamFallbackCover } from '../lib/lookup'

export function CoverArt({ item, className = '', compact = false }: { item: Pick<MediaItem, 'coverUrl' | 'title' | 'category'>; className?: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false)
  const [src, setSrc] = useState(item.coverUrl)
  useEffect(() => {
    setFailed(false)
    setSrc(item.coverUrl)
  }, [item.coverUrl])
  const cfg = CATEGORY_MAP[item.category]
  const Icon = cfg.icon
  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          // Steam portrait art is missing for some games: fall back to the wide header image once.
          const alt = steamFallbackCover(src)
          if (alt && alt !== src) setSrc(alt)
          else setFailed(true)
        }}
        className={`aspect-[2/3] rounded-lg object-cover bg-zinc-800 ${className}`}
      />
    )
  }
  return (
    <div
      className={`relative aspect-[2/3] overflow-hidden rounded-lg ring-1 ring-white/5 ${className}`}
      style={{ background: `linear-gradient(150deg, ${cfg.color}55 0%, #283033 70%)` }}
      aria-hidden
    >
      {compact ? (
        <Icon className="absolute left-1/2 top-1/2 h-1/3 w-1/3 -translate-x-1/2 -translate-y-1/2 text-white/50" />
      ) : (
        <>
          <Icon className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-white/40" />
          <div className="absolute inset-x-0 bottom-0 p-1.5">
        <p className="line-clamp-3 text-[10px] font-semibold leading-tight text-white/85">{item.title}</p>
          </div>
        </>
      )}
    </div>
  )
}

export function CategoryBadge({ category, short = false }: { category: Category; short?: boolean }) {
  const cfg = CATEGORY_MAP[category]
  const Icon = cfg.icon
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${cfg.badge}`}>
      <Icon className="h-3 w-3" />
      {!short && cfg.label}
    </span>
  )
}

export function ScorePill({ item, onClick }: { item: { rating: number | null; provisional: boolean }; onClick?: () => void }) {
  const content =
    item.rating == null ? (
      <span className="text-zinc-500">Unranked</span>
    ) : (
      <>
        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
        <span className="tabular-nums">{item.rating.toFixed(2)}</span>
        {item.provisional && <span className="text-zinc-500" title="Provisional — finish ranking it later">~</span>}
      </>
    )
  const cls = 'inline-flex items-center gap-1 rounded-md bg-zinc-800/80 px-2 py-0.5 text-sm font-semibold text-zinc-100'
  if (!onClick) return <span className={cls}>{content}</span>
  return (
    <button type="button" onClick={onClick} className={`${cls} hover:bg-zinc-700`} title="Click to fine-tune score">
      {content}
    </button>
  )
}

/** Open-modal stack so Escape only closes the topmost one. */
const modalStack: symbol[] = []

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const me = Symbol('modal')
    modalStack.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalStack[modalStack.length - 1] === me) onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      modalStack.splice(modalStack.indexOf(me), 1)
      document.body.style.overflow = modalStack.length ? 'hidden' : prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800/80 bg-zinc-950/95 px-5 py-3.5 backdrop-blur">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function Pills<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { key: T; label: string }[] }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
            value === o.key ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 hover:text-zinc-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ title, body, action }: { icon?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <WormPeek className="mb-2" />
      <p className="font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-zinc-400">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
