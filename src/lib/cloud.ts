/**
 * The Supabase side of sync: the client, sign-in, and the `Remote` the sync engine talks to.
 *
 * Configured by two build-time variables (Vercel → Settings → Environment Variables, and .env.local):
 *   VITE_SUPABASE_URL              e.g. https://abcd1234.supabase.co
 *   VITE_SUPABASE_PUBLISHABLE_KEY  the project's publishable ("anon") key
 * Both are meant to be public: the key alone can't read anything, because every table has row-level security
 * (supabase/schema.sql) and only returns the signed-in user's own rows. Never put the service-role / secret key here.
 * Without them, `cloud` is null and the app runs exactly as before (local only).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { MediaItem, SubEntry } from '../types'
import type { Remote, Table } from './sync.ts'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const key = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined)?.trim()

export const cloud: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
      })
    : null

export function cloudRemote(c: SupabaseClient): Remote {
  return {
    async pull(t: Table, afterSeq: number, limit: number) {
      const { data, error } = await c.from(t).select('data, server_seq').gt('server_seq', afterSeq).order('server_seq').limit(limit)
      if (error) throw new Error(error.message)
      return (data ?? []).map((r: { data: unknown; server_seq: number | string }) => ({ data: r.data, seq: Number(r.server_seq) }))
    },
    async push(t: Table, records: (MediaItem | SubEntry)[]) {
      const { error } = await c.rpc('push_records', { tbl: t, records: records.map((r) => ({ id: r.id, data: r })) })
      if (error) throw new Error(error.message)
    },
  }
}

/** Emails a sign-in link (and, if the email template includes it, a 6-digit code). */
export async function sendSignInEmail(c: SupabaseClient, email: string) {
  const redirect = `${window.location.origin}${window.location.pathname}`
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } })
  if (error) throw new Error(error.message)
}

/** The 6-digit code from the same email: for the phone's home-screen app, where the link opens in the browser instead. */
export async function verifySignInCode(c: SupabaseClient, email: string, code: string) {
  const { error } = await c.auth.verifyOtp({ email, token: code.trim(), type: 'email' })
  if (error) throw new Error(error.message)
}
