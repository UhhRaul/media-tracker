/**
 * Runs the sync engine (lib/sync.ts) against Supabase (lib/cloud.ts) in the background and exposes its status.
 *
 * When it syncs: right after sign-in, on app start, when the tab comes back into view, when the network comes
 * back, every 5 minutes, and ~3 s after a local change. Only one run at a time; a request during a run queues
 * one more run. Signed out (or Supabase not configured) = nothing happens and the app is local-only as before.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { cloud, cloudRemote, sendSignInEmail, verifySignInCode } from '../lib/cloud'
import { dirtyCount, emptySyncState, loadSyncState, saveSyncState, syncOnce, type Local } from '../lib/sync'
import { useLibrary } from './LibraryContext'

export type SyncStatus = 'unconfigured' | 'signed_out' | 'syncing' | 'synced' | 'offline' | 'error'

interface SyncApi {
  status: SyncStatus
  email: string | null
  /** may see owner-only setup (Search setup). True on a copy without sync (your own computer), else only for the account marked owner in Supabase. Cosmetic: keys never reach any browser. */
  isOwner: boolean
  lastSyncedAt: string | null
  /** changes on this device not uploaded yet */
  pending: number
  error: string | null
  syncNow: () => void
  sendLink: (email: string) => Promise<void>
  verifyCode: (email: string, code: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<SyncApi | null>(null)
const EVERY_MS = 5 * 60_000
const AFTER_EDIT_MS = 3_000

export function SyncProvider({ children }: { children: ReactNode }) {
  const lib = useLibrary()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!cloud)
  const [status, setStatus] = useState<SyncStatus>(cloud ? 'signed_out' : 'unconfigured')
  const [error, setError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadSyncState().lastSyncedAt)
  const [pending, setPending] = useState(0)

  const sessionRef = useRef<Session | null>(null)
  sessionRef.current = session
  const libRef = useRef(lib)
  libRef.current = lib
  const running = useRef(false)
  const again = useRef(false)

  // Session: restore the saved one (and finish a magic-link sign-in in the URL), then follow changes.
  useEffect(() => {
    if (!cloud) return
    let alive = true
    cloud.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setReady(true)
    })
    const { data } = cloud.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  const run = useCallback(async () => {
    const s = sessionRef.current
    if (!cloud || !s) return
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    setStatus('syncing')
    try {
      do {
        again.current = false
        let state = loadSyncState()
        // First sync for this account on this device: start fresh, which merges this device's library in.
        if (state.userId !== s.user.id) state = emptySyncState(s.user.id)
        const local: Local = { get: () => libRef.current.getAll(), merge: (i, e) => void libRef.current.mergeIn(i, e) }
        const r = await syncOnce(local, cloudRemote(cloud), state)
        saveSyncState(r.state)
        setLastSyncedAt(r.state.lastSyncedAt)
        setPending(dirtyCount(libRef.current.getAll(), r.state))
      } while (again.current)
      setError(null)
      setStatus('synced')
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      setStatus(offline ? 'offline' : 'error')
      setError(offline ? null : (e as Error).message)
    } finally {
      running.current = false
    }
  }, [])

  // Signed in / out.
  useEffect(() => {
    if (!cloud || !ready) return
    if (session) void run()
    else setStatus('signed_out')
  }, [session, ready, run])

  // Periodic, on focus, and when back online.
  useEffect(() => {
    if (!cloud) return
    const kick = () => {
      if (document.visibilityState === 'visible') void run()
    }
    const timer = window.setInterval(kick, EVERY_MS)
    document.addEventListener('visibilitychange', kick)
    window.addEventListener('online', kick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', kick)
      window.removeEventListener('online', kick)
    }
  }, [run])

  // Shortly after a local change. (Pulled changes also land here, but leave nothing dirty, so no extra run.)
  useEffect(() => {
    if (!cloud || !session) return
    const n = dirtyCount(lib.getAll(), loadSyncState())
    setPending(n)
    if (n === 0) return
    const t = window.setTimeout(() => void run(), AFTER_EDIT_MS)
    return () => window.clearTimeout(t)
  }, [lib.items, lib.entries, lib, session, run])

  const api = useMemo<SyncApi>(
    () => ({
      status,
      email: session?.user.email ?? null,
      isOwner: !cloud || session?.user.app_metadata?.wormhole_owner === true,
      lastSyncedAt,
      pending,
      error,
      syncNow: () => void run(),
      sendLink: async (email) => {
        if (!cloud) throw new Error('Sync is not set up on this site yet.')
        await sendSignInEmail(cloud, email)
      },
      verifyCode: async (email, code) => {
        if (!cloud) throw new Error('Sync is not set up on this site yet.')
        await verifySignInCode(cloud, email, code)
      },
      // Keeps this device's library (and its sync bookkeeping, so signing back in continues where it left off).
      signOut: async () => {
        if (!cloud) return
        await cloud.auth.signOut()
      },
    }),
    [status, session, lastSyncedAt, pending, error, run],
  )

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useSync() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSync must be used inside SyncProvider')
  return v
}
