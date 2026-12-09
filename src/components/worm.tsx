import { useEffect, useRef } from 'react'

/** Worm-themed visual pieces. Pure decoration: every one has a text equivalent nearby or an aria-label. */

const GREEN = '#22c55e'
/** unfilled segments: follows the theme (a mid neutral in both) */
const GREY = 'var(--color-zinc-700)'
const EYE = '#202729'
const MAX_SEGMENTS = 24

/**
 * Segmented worm progress bar. Each segment is one episode/issue/chapter (up to 24; longer runs are scaled).
 * One-offs (movies, or anything without a total) show a short worm that's all grey or all green.
 */
export function WormProgress({ current, total, done = false, className = '' }: { current: number | null; total: number | null; done?: boolean; className?: string }) {
  const oneOff = !total || total <= 0
  const n = oneOff ? 8 : Math.min(total, MAX_SEGMENTS)
  const filled = oneOff ? (done ? n : 0) : total! <= MAX_SEGMENTS ? Math.min(n, current ?? 0) : Math.round(((current ?? 0) / total!) * n)
  const complete = done || filled >= n

  // Pop the segments that just turned green.
  const prev = useRef(filled)
  const popFrom = prev.current
  useEffect(() => {
    prev.current = filled
  }, [filled])

  return (
    <div className={`flex items-center ${className}`} role="img" aria-label={oneOff ? (complete ? 'Finished' : 'Not finished') : `${current ?? 0} of ${total}`}>
      <div className="flex flex-1 items-center gap-[2px]">
        {Array.from({ length: n }, (_, i) => {
          const on = i < filled
          const tail = i === 0
          return (
            <span
              key={i}
              className={`block flex-1 rounded-full transition-colors duration-300 ${tail ? 'h-1.5 max-w-3' : 'h-2'} ${on && i >= popFrom ? 'worm-pop' : ''}`}
              style={{ background: on ? GREEN : GREY, transform: `translateY(${Math.sin(i * 0.9) * 0.9}px)`, animationDelay: on && i >= popFrom ? `${(i - popFrom) * 40}ms` : undefined }}
            />
          )
        })}
      </div>
      {/* head */}
      <span className="relative ml-[2px] block h-3 w-3 shrink-0 rounded-full transition-colors duration-300" style={{ background: complete ? GREEN : GREY }}>
        <span className="absolute right-[2px] top-[3px] block h-[3px] w-[3px] rounded-full" style={{ background: EYE }} />
      </span>
    </div>
  )
}

/** Little worm wiggling in place — the loading indicator. */
export function WormLoader({ className = '', label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 44 14" className={`h-3.5 w-11 ${className}`} role="img" aria-label={label}>
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} className="worm-wiggle" style={{ animationDelay: `${i * 0.09}s` }} cx={4 + i * 6.5} cy={7} r={i === 0 ? 2.4 : 3} fill={GREEN} />
      ))}
      <g className="worm-wiggle" style={{ animationDelay: '0.45s' }}>
        <circle cx={38} cy={7} r={3.8} fill={GREEN} />
        <circle cx={39.4} cy={5.9} r={0.9} fill={EYE} />
      </g>
    </svg>
  )
}

/** Worm peeking out of a book — used on empty screens. */
export function WormPeek({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 76" className={`h-20 w-24 ${className}`} aria-hidden>
      {/* book */}
      <rect x={14} y={42} width={68} height={28} rx={4} fill="var(--color-zinc-800)" stroke="var(--color-zinc-700)" strokeWidth={1.5} />
      <path d="M20 50h56M20 56h56M20 62h56" stroke="var(--color-zinc-700)" strokeWidth={1.2} strokeLinecap="round" />
      <ellipse cx={47} cy={42.5} rx={7} ry={2.4} fill="#1b2123" />
      {/* worm */}
      <g className="worm-bob">
        <path d="M47 43 C47 31 51 24 61 21" fill="none" stroke={GREEN} strokeWidth={8} strokeLinecap="round" strokeDasharray="5.2 1.8" />
        <circle cx={64} cy={20.5} r={5.4} fill={GREEN} />
        <circle cx={66} cy={18.8} r={1.3} fill={EYE} />
        <path d="M63.5 23 q1.6 1.2 3.2 0" fill="none" stroke={EYE} strokeWidth={0.9} strokeLinecap="round" />
      </g>
    </svg>
  )
}

/** Worm with a full belly (just binged). Sized and stroked like a lucide icon. */
export function BingeWormIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 17.5c1.6-1.6 3.4-1.6 5-.6" />
      <circle cx={11.5} cy={14.5} r={4.6} />
      <path d="M15.6 12.6c.9-1.6 2-2.4 3.2-2.4" />
      <circle cx={20} cy={10} r={1.6} fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Top-3 rank badges: a worm bent into the digit; #1 wears a crown. */
const DIGITS: Record<1 | 2 | 3, { d: string; head: [number, number]; eye: [number, number] }> = {
  1: { d: 'M13 27 L13 6 L8.5 9.5', head: [8.5, 9.5], eye: [7.6, 8.8] },
  2: { d: 'M6 10 C6 4 18 4 18 10 C18 15 7 19 6 27 L17.5 27', head: [17.5, 27], eye: [18.3, 26.2] },
  3: { d: 'M6.5 7 C9 3 18 4 17 9.5 C16.5 13 13 14 11 14 C17 14 19 18 17.5 22.5 C15.5 28 8.5 28 6.5 25', head: [6.5, 25], eye: [5.6, 24.4] },
}

export function RankWorm({ rank, className = 'h-12 w-9' }: { rank: 1 | 2 | 3; className?: string }) {
  const g = DIGITS[rank]
  return (
    <svg viewBox="0 -6 24 37" className={className} role="img" aria-label={`#${rank}`}>
      <path d={g.d} fill="none" stroke={GREEN} strokeWidth={3.8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2.2 1.9" />
      <circle cx={g.head[0]} cy={g.head[1]} r={3.1} fill={GREEN} />
      <circle cx={g.eye[0]} cy={g.eye[1]} r={0.85} fill={EYE} />
      {rank === 1 && <path d="M3.2 6.2 L3.2 0.6 L6 3.4 L8.5 -1.6 L11 3.4 L13.8 0.6 L13.8 6.2 Z" fill="#facc15" stroke="#a16207" strokeWidth={0.7} strokeLinejoin="round" />}
    </svg>
  )
}

/** Small worm used as the selected-tab indicator. Re-mounting it (new key) replays the crawl animation. */
export function TabWorm({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 8" className={`worm-crawl h-2 w-[30px] ${className}`} aria-hidden>
      <path d="M2 4.6 C6 2.4 10 6.6 14 4.4 C17.5 2.6 20 5.8 23 4.4" fill="none" stroke={GREEN} strokeWidth={3} strokeLinecap="round" strokeDasharray="2.6 1" />
      <circle cx={26} cy={4} r={2.6} fill={GREEN} />
      <circle cx={26.9} cy={3.2} r={0.7} fill={EYE} />
    </svg>
  )
}

/**
 * App logo: the Project Worms mascot style (bold body, dark outline, shine stripe, ring marks, big outlined
 * eyes) in Wormhole green, curled 300° around the hole, on a charcoal tile.
 * Keep public/favicon.svg in sync (same drawing).
 */
export function WormholeLogo({ className = 'h-8 w-8', tile = true }: { className?: string; tile?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Wormhole">
      {tile && <rect width={64} height={64} rx={15} fill="#202729" />}
      {/* the hole */}
      <circle cx={32} cy={33} r={8.2} fill="#0c1112" />
      <circle cx={32} cy={33} r={8.2} fill="none" stroke="#3a2a1d" strokeWidth={1.4} opacity={0.8} />
      {/* body: outline, fill, shine */}
      <path d={LOGO_BODY} fill="none" stroke="#14532d" strokeWidth={12.5} strokeLinecap="round" />
      <path d={LOGO_BODY} fill="none" stroke={GREEN} strokeWidth={8.6} strokeLinecap="round" />
      <path d="M20.8 17 A19.5 19.5 0 0 0 13.17 27.95" fill="none" stroke="#bbf7d0" strokeWidth={2.2} strokeLinecap="round" opacity={0.85} />
      {/* ring marks across the lower body */}
      <path d="M38.13 46.14 L40.24 50.67 M35.75 47 L37.05 51.84" stroke="#15803d" strokeWidth={1.5} strokeLinecap="round" />
      {/* head + eyes */}
      <circle cx={47.2} cy={23.8} r={6.6} fill={GREEN} stroke="#14532d" strokeWidth={2.4} />
      <circle cx={44.4} cy={17.4} r={4} fill="#fff" stroke="#14532d" strokeWidth={1.9} />
      <circle cx={51.4} cy={18.6} r={4} fill="#fff" stroke="#14532d" strokeWidth={1.9} />
      <circle cx={45.1} cy={17.9} r={2.1} fill="#202729" />
      <circle cx={52.1} cy={19.1} r={2.1} fill="#202729" />
      <circle cx={45.7} cy={17.1} r={0.7} fill="#fff" />
      <circle cx={52.7} cy={18.3} r={0.7} fill="#fff" />
    </svg>
  )
}
/** Arc of radius 17 around (32,33): tail at the top, counter-clockwise 300°, ending at the head (top right). */
const LOGO_BODY = 'M32 16 A17 17 0 1 0 46.72 24.5'
