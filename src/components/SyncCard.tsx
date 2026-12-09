import { useState } from 'react'
import { Cloud, CloudOff, LogOut, Mail, RefreshCw } from 'lucide-react'
import { useSync } from '../store/SyncContext'

const ago = (iso: string | null) => {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86_400)} d ago`
}

/** "Sync across devices": sign in with an emailed link or code, then shows sync status. */
export function SyncCard({ onExportFirst }: { onExportFirst: () => void }) {
  /** running as the installed app (home-screen icon), where emailed links open in the browser instead */
  const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  const sync = useSync()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  if (sync.status === 'unconfigured') {
    return (
      <div className="card p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-full bg-zinc-800 p-2 text-zinc-400"><CloudOff className="h-5 w-5" /></div>
          <div>
            <h2 className="text-lg font-semibold">Sync across devices</h2>
            <p className="mt-0.5 text-sm text-zinc-400">Not set up on this site yet. See docs/supabase-setup.md in the project.</p>
          </div>
        </div>
      </div>
    )
  }

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (sync.status === 'signed_out') {
    return (
      <div className="card border-green-500/30 p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-full bg-green-500/15 p-2 text-green-300"><Cloud className="h-5 w-5" /></div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Sync across devices</h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              Sign in to keep one library on your phone, computer and TV. This device's library is merged in, never replaced.{' '}
              <button className="text-green-400 underline-offset-2 hover:underline" onClick={onExportFirst}>Export a backup first</button> to be safe.
            </p>
          </div>
        </div>
        {!sentTo ? (
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault()
              const to = email.trim()
              if (to) void act(async () => {
                await sync.sendLink(to)
                setSentTo(to)
              })
            }}
          >
            <input className="field flex-1" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <button className="btn-primary" disabled={busy}><Mail className="h-4 w-4" /> Email me a sign-in link</button>
          </form>
        ) : (
          <div className="mt-4 space-y-2">
            <p className="text-sm text-zinc-300">
              Sent to <span className="font-medium">{sentTo}</span>.{' '}
              {installed
                ? 'Type the 6-digit code from the email here (the link would open in your browser, not this app).'
                : 'Open the link in this same browser (it only works where it was requested), or type the 6-digit code from the email here.'}
            </p>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault()
                void act(() => sync.verifyCode(sentTo, code))
              }}
            >
              <input className="field flex-1 tracking-widest" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="btn-primary" disabled={busy || code.trim().length < 6}>Sign in</button>
              <button type="button" className="btn-ghost" onClick={() => { setSentTo(null); setCode('') }}>Use another email</button>
            </form>
          </div>
        )}
        {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
      </div>
    )
  }

  const line =
    sync.status === 'syncing' ? 'Syncing…'
    : sync.status === 'offline' ? `Offline. Changes are saved here and sync when you're back online.`
    : sync.status === 'error' ? `Couldn't sync: ${sync.error ?? 'unknown error'}`
    : `Synced ${ago(sync.lastSyncedAt)}`

  return (
    <div className={`card p-5 ${sync.status === 'error' ? 'border-red-500/40' : 'border-green-500/30'}`}>
      <div className="flex items-start gap-3">
        <div className={`rounded-full p-2 ${sync.status === 'error' ? 'bg-red-500/15 text-red-300' : 'bg-green-500/15 text-green-300'}`}>
          {sync.status === 'offline' ? <CloudOff className="h-5 w-5" /> : <Cloud className="h-5 w-5" />}
        </div>
        <div className="flex-1">
          <h2 className="text-lg font-semibold">Sync across devices</h2>
          <p className="mt-0.5 text-sm text-zinc-400">Signed in as {sync.email}</p>
          <p className={`mt-1 text-sm ${sync.status === 'error' ? 'text-red-300' : 'text-zinc-300'}`}>
            {line}
            {sync.pending > 0 && sync.status !== 'syncing' && ` · ${sync.pending} change${sync.pending === 1 ? '' : 's'} waiting`}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={sync.syncNow} disabled={sync.status === 'syncing'}>
          <RefreshCw className={`h-4 w-4 ${sync.status === 'syncing' ? 'animate-spin' : ''}`} /> Sync now
        </button>
        <button className="btn-ghost" onClick={() => void act(sync.signOut)} disabled={busy}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
      <p className="mt-2 text-[11px] text-zinc-500">Signing out keeps this device's library; it just stops syncing.</p>
      {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
    </div>
  )
}
