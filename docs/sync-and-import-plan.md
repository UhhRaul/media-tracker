# Wormhole: synced backend + library imports (plan)

Decided 2026-12-08: **Supabase** (Postgres + auth + row-level security), **email magic-link** sign-in, and
importers for every category. The Fire TV (FireLauncher) never signs in; it reads `/api/tv-feed` with a
read-only token (contract: FireLauncher `docs/wormhole-integration.md`).

## Principles

- **Local-first.** localStorage stays the working copy, so the app is instant and works offline. Sync runs in the
  background: push local changes, pull remote ones. Signed out = today's app, unchanged.
- **Same shapes.** `MediaItem` / `SubEntry` don't change for sync, apart from the delete marker below. The sync
  engine lives in `src/lib/sync.ts` with no React, like the rest of `src/lib`.
- **Newest edit wins, per record** (the rule `mergeItems()` in `backup.ts` already uses). Good enough for one
  person on a few devices; no field-level merging.
- **Imports never write straight into the library.** Every importer produces candidates → a review screen
  (new / already have / conflicts) → you confirm.
- Secrets (Supabase service key, Trakt client secret, Steam key, user tokens) live only in Vercel env vars or
  Supabase, never in the browser bundle, logs, or URLs.

## Phase A: groundwork (no accounts needed)

1. Install Node.js LTS on the PC so we can run, test and build locally (until now the repo was updated by
   uploading on github.com).
2. **Delete markers.** Add `deletedAt: string | null` to `MediaItem` and `SubEntry`. Deleting sets it (and bumps
   `updatedAt`) instead of removing the record; every view filters deleted records out; `normalizeItem()` accepts
   it so old backups still import. Markers older than 90 days and already synced get purged.
   Without this, an item deleted on the phone comes back from the PC.
3. Tests for merge + delete rules in `scripts/`.

## Phase B: Supabase sync

- Tables `items` and `entries`: `id uuid`, `user_id uuid` (= `auth.uid()`), `data jsonb` (the whole record),
  `updated_at` (the record's own), `deleted_at`, and `server_seq bigint` set by a trigger from a sequence on every
  write. Row-level security: a user can only read/write rows with their own `user_id`.
- **Pull** = rows with `server_seq` > the last one this device saw (server ordering, so a device with a wrong
  clock can't miss changes). **Push** = records changed locally since the last push (a small "dirty" set kept in
  localStorage). Server rejects a push that is older than what it has (`updated_at` check in an upsert function).
- Runs: on sign-in, app start, tab focus, every few minutes, and shortly after each edit. Supabase Realtime can
  make other open devices update live (later, optional).
- **First sign-in on a device:** merges this device's library into the cloud (newest wins), never replaces it.
  Export a backup first; the app offers that button at the moment.
- UI: sign-in card on the Backup tab ("Sync across devices"), status line (Synced 2 min ago / Offline / error),
  Sign out (keeps the local copy).
- Free-tier note: Supabase pauses a free project after about a week with no traffic; normal use (and the TV feed)
  keeps it awake. Verify the current rule when we set it up.

## Phase C: Fire TV feed

- `watchOn` on `MediaItem`: "Watching on…" picker (service name + Fire TV package) + optional title link.
- Settings → "TV feed token": create / revoke. Stored hashed in a `feed_tokens` table.
- `GET /api/tv-feed` (Vercel function, Supabase service key server-side): checks `Authorization: Bearer`,
  returns version-1 JSON per the contract. Then FireLauncher's `WormholeFeedSource` gets built on the TV side.

## Phase D: importers

Shared: `src/lib/importers/<source>.ts` parsers (pure, tested with sample files in `scripts/fixtures`), a
matcher (same source id → same item; else normalized title + year), and the review screen. Optional "look up
covers" step reuses today's search sources.

| Category | Source | How | Notes |
|---|---|---|---|
| Movies/TV | **Trakt** | API (OAuth) | Best source: watched movies, every watched episode, ratings, watchlist. Client secret + refresh token stay server-side. Can re-sync later. |
| Movies/TV | Letterboxd | CSV export (zip) | `diary.csv`, `ratings.csv`, `watchlist.csv`. Movies only. Ratings 0.5–5 → tier only (rankings stay yours). |
| Movies/TV | Netflix | "Viewing activity" CSV | Title strings like "Show: Season 1: Episode"; parse into show + episodes. Per-profile. |
| Books | Goodreads | CSV export | Shelves → status, dates read, rating, ISBN (→ Open Library cover). |
| Books | StoryGraph | CSV export | Similar columns to Goodreads. |
| Books | Hardcover | API (personal token) | Token kept server-side or pasted per import. |
| Games | **Steam** | Web API | Owned games + playtime + achievements; needs a free Steam API key (server) + your profile/game details set to public. Playtime > 0 → in progress/completed is your call per game in review. |
| Games | Xbox | Unofficial (OpenXBL) | Third-party service with its own key. Fragile; later, optional. |
| Games | PlayStation | Unofficial (`psn-api`) | Needs an NPSSO token, which is effectively a login to your PSN account. Last, optional, and only if you accept that. |
| Comics | League of Comic Geeks / CLZ | CSV export | Column formats to be confirmed from a real export. Matched to Metron for issue counts. |
| Podcasts | Any podcast app | OPML export | Feed URLs → `rssUrl`, totals from RSS. Subscriptions only (no per-episode history in OPML). |

Order: file importers first (no keys, fully testable offline), then Trakt, Steam, Hardcover, then the
unofficial console sources. Provider facts (APIs, export columns, limits) get re-checked against current docs
as each importer is built.

## What you'll do by hand (I'll walk through each when we get there)

- Install Node.js LTS (one command).
- Create a free Supabase account + project, paste its URL and keys into Vercel env vars and `.env.local`.
- Turn on email sign-in in Supabase and add the site URL as a redirect.
- Per importer: download your export file, or create the API app/key (Trakt app, Steam key).
