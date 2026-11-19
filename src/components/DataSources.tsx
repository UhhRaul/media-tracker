import { useEffect, useState } from 'react'
import { CheckCircle2, CircleDashed, ExternalLink, KeyRound, RefreshCw } from 'lucide-react'
import { getLookupStatus, PROVIDER_INFO, type LookupStatus, type ProviderKey } from '../lib/lookup'

const ORDER: ProviderKey[] = ['tmdb', 'openlibrary', 'steam', 'metron', 'itunes', 'rawg', 'comicvine']
const OPTIONAL: ProviderKey[] = ['metron', 'rawg', 'comicvine']

/** Shows which online databases are connected and how to add the missing keys. */
export function DataSources() {
  const [status, setStatus] = useState<LookupStatus | null | undefined>(undefined)
  const refresh = (force = false) => getLookupStatus(force).then(setStatus)
  useEffect(() => {
    void refresh()
  }, [])

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Search setup</h2>
          <p className="mt-0.5 text-sm text-zinc-400">Behind-the-scenes databases that fill in covers, years, counts and episode titles as you type a title.</p>
        </div>
        <button className="btn-ghost shrink-0 p-2" onClick={() => refresh(true)} aria-label="Re-check">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {status === null && (
        <p className="mt-3 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
          Not available in this copy. Lookups need the app's server step, which runs when you start it on your computer with <span className="font-mono">npm run dev</span> (and later on
          your own hosting).
        </p>
      )}

      <ul className="mt-3 divide-y divide-zinc-800/80">
        {ORDER.map((k) => {
          const info = PROVIDER_INFO[k]
          const ok = !!status?.[k]
          return (
            <li key={k} className="flex items-center gap-3 py-2.5">
              {ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : info.envVar ? <KeyRound className="h-4 w-4 shrink-0 text-amber-300" /> : <CircleDashed className="h-4 w-4 shrink-0 text-zinc-600" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {info.name} <span className="font-normal text-zinc-500">· {info.covers}</span>
                </p>
                <p className="text-[11px] text-zinc-500">
                  {status === null
                    ? info.envVar
                      ? `Needs ${info.envVar}`
                      : 'No key needed'
                    : ok
                      ? 'Connected'
                      : k === 'metron'
                        ? `Optional: add ${info.envVar}. Until then comics search Open Library.`
                        : OPTIONAL.includes(k)
                          ? `Optional extra: add ${info.envVar} to search it too`
                          : `Add ${info.envVar} in Vercel → Settings → Environment Variables`}
                </p>
              </div>
              {info.keyUrl && !ok && (
                <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs text-green-300 hover:text-green-200">
                  {k === 'metron' ? 'Sign up' : 'Get key'} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </li>
          )
        })}
      </ul>

      <details className="mt-2 text-sm text-zinc-400">
        <summary className="cursor-pointer text-zinc-300">How to add keys</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs">
          <li>Create the free accounts from the links above (TMDB: copy the API Read Access Token; Metron: just your username and password).</li>
          <li>
            In Vercel: your project → Settings → Environment Variables. Add <span className="font-mono">TMDB_TOKEN</span>, <span className="font-mono">METRON_USERNAME</span> and{' '}
            <span className="font-mono">METRON_PASSWORD</span> (and optionally <span className="font-mono">RAWG_API_KEY</span> / <span className="font-mono">COMICVINE_API_KEY</span>).
          </li>
          <li>Deployments → ⋯ → Redeploy, then tap the refresh button here.</li>
        </ol>
        <p className="mt-2 text-[11px] text-zinc-500">Keys stay on your computer: the browser never sees them. Every source that's set up is searched at once and the results are combined. Data and images belong to their sources (TMDB, Open Library, Steam, Metron, RAWG, Comic Vine, Apple).</p>
      </details>
    </div>
  )
}
