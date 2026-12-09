import { useRef, useState } from 'react'
import { ClipboardCopy, Download, ShieldCheck, TriangleAlert, Upload } from 'lucide-react'
import { backupFileName, buildBackup, downloadJson, parseBackup, type ParsedBackup } from '../lib/backup'
import { shortDate } from '../lib/dates'
import { useLibrary } from '../store/LibraryContext'
import { DataSources } from '../components/DataSources'
import { SyncCard } from '../components/SyncCard'
import { useSync } from '../store/SyncContext'

const STALE_DAYS = 14

export function Backup() {
  const lib = useLibrary()
  const sync = useSync()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [pending, setPending] = useState<ParsedBackup | null>(null)
  const [paste, setPaste] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [confirmWipe, setConfirmWipe] = useState(false)

  const daysSince = lib.lastExportedAt ? Math.floor((Date.now() - Date.parse(lib.lastExportedAt)) / 86_400_000) : null
  const stale = lib.items.length > 0 && (daysSince == null || daysSince >= STALE_DAYS)

  const exportFile = async () => {
    const ok = await downloadJson(buildBackup(lib.items, lib.entries), backupFileName())
    if (ok) {
      lib.markExported()
      setMsg({ kind: 'ok', text: `Downloaded ${lib.items.length} items. Keep it somewhere safe, like OneDrive or Google Drive.` })
    } else setMsg({ kind: 'err', text: 'The download was blocked or declined. Use "Copy JSON" instead.' })
  }

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(buildBackup(lib.items, lib.entries), null, 2))
      lib.markExported()
      setMsg({ kind: 'ok', text: 'Backup JSON copied to clipboard. Paste it into a note or file to keep it.' })
    } catch {
      setMsg({ kind: 'err', text: 'Clipboard access was blocked by the browser.' })
    }
  }

  const readText = (text: string) => {
    try {
      const parsed = parseBackup(text)
      setPending(parsed)
      setMsg(null)
    } catch (e) {
      setPending(null)
      setMsg({ kind: 'err', text: (e as Error).message })
    }
  }

  const onFile = async (f: File | undefined) => {
    if (!f) return
    readText(await f.text())
    if (fileRef.current) fileRef.current.value = ''
  }

  const applyImport = (mode: 'merge' | 'replace') => {
    if (!pending) return
    if (mode === 'replace') {
      lib.replaceAll(pending.items, pending.entries)
      setMsg({ kind: 'ok', text: `Library replaced with ${pending.items.length} items and ${pending.entries.length} episodes/issues.` })
    } else {
      const r = lib.mergeIn(pending.items, pending.entries)
      setMsg({ kind: 'ok', text: `Merged: ${r.added} added, ${r.updated} updated with newer copies (plus ${r.entriesAdded} new episodes/issues).` })
    }
    setPending(null)
    setPaste('')
    setShowPaste(false)
  }

  return (
    <div className="space-y-4">
      <SyncCard onExportFirst={exportFile} />
      <div className={`card p-5 ${stale ? 'border-amber-500/40' : 'border-emerald-500/30'}`}>
        <div className="flex items-start gap-3">
          <div className={`rounded-full p-2 ${stale ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
            {stale ? <TriangleAlert className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Back up your library</h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              Your library is saved in this browser only. Clearing site data or switching devices loses it, so export a backup regularly.
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              {lib.items.length} items · {lib.entries.length} episodes/issues · Last backup: {lib.lastExportedAt ? `${shortDate(lib.lastExportedAt.slice(0, 10))} (${daysSince}d ago)` : 'never'}
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button className="btn-primary py-3 text-base" onClick={exportFile} disabled={lib.items.length === 0}>
            <Download className="h-5 w-5" /> Export JSON backup
          </button>
          <button className="btn-ghost py-3" onClick={copyJson} disabled={lib.items.length === 0}>
            <ClipboardCopy className="h-4 w-4" /> Copy JSON
          </button>
        </div>
        <p className="mt-2 text-[11px] text-zinc-500">If no file downloads (some embedded viewers block downloads), use Copy JSON and paste it into a note or .json file.</p>
      </div>

      <div className="card p-5">
        <h2 className="text-lg font-semibold">Restore from backup</h2>
        <p className="mt-0.5 text-sm text-zinc-400">Import a JSON file you exported earlier. You'll choose whether to merge or replace.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button className="btn-ghost py-3" onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" /> Choose backup file
          </button>
          <button className="btn-ghost py-3" onClick={() => setShowPaste((s) => !s)}>
            Paste JSON instead
          </button>
        </div>
        {showPaste && (
          <div className="mt-3 space-y-2">
            <textarea className="field min-h-32 font-mono text-xs" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder='{"app":"media-tracker","items":[…]}' />
            <button className="btn-ghost w-full" onClick={() => readText(paste)} disabled={!paste.trim()}>
              Read pasted JSON
            </button>
          </div>
        )}
        {pending && (
          <div className="mt-4 rounded-xl border border-green-500/40 bg-green-500/10 p-4">
            <p className="text-sm">
              Found <span className="font-semibold">{pending.items.length}</span> items
              {pending.entries.length > 0 && <> and {pending.entries.length} episodes/issues</>}
              {pending.exportedAt && <> from a backup made {shortDate(pending.exportedAt.slice(0, 10))}</>}
              {pending.skipped > 0 && <span className="text-amber-300"> ({pending.skipped} unreadable entries skipped)</span>}.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button className="btn-primary" onClick={() => applyImport('merge')}>
                Merge with my library
              </button>
              <button className="btn-danger" onClick={() => applyImport('replace')}>
                Replace my library
              </button>
            </div>
            <p className="mt-2 text-[11px] text-zinc-400">Merge keeps everything and uses the newer copy when the same entry is in both.</p>
          </div>
        )}
      </div>

      {msg && (
        <p className={`rounded-lg px-3 py-2 text-sm ${msg.kind === 'ok' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-red-500/10 text-red-200'}`} role="status">
          {msg.text}
        </p>
      )}

      {!lib.saveOk && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">
          This browser isn't letting the app save (private mode or storage blocked). Export a backup before closing the tab.
        </p>
      )}

      {/* Owner-only: other people don't need (or get) the setup instructions */}
      {sync.isOwner && <DataSources />}

      <div className="card border-red-900/40 p-5">
        <h2 className="font-semibold text-red-200">Danger zone</h2>
        <p className="mt-0.5 text-sm text-zinc-400">Erase every entry from this browser. Export first.</p>
        {confirmWipe ? (
          <div className="mt-3 flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setConfirmWipe(false)}>
              Cancel
            </button>
            <button
              className="btn-danger flex-1"
              onClick={() => {
                lib.replaceAll([], [])
                setConfirmWipe(false)
                setMsg({ kind: 'ok', text: 'Library cleared.' })
              }}
            >
              Yes, erase everything
            </button>
          </div>
        ) : (
          <button className="btn-danger mt-3" onClick={() => setConfirmWipe(true)} disabled={lib.items.length === 0}>
            Clear library
          </button>
        )}
      </div>
    </div>
  )
}
