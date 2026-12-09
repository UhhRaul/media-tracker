# Wormhole (media tracker) — project guide for Claude

Personal, dark-mode media tracking web app: movies, TV shows, books, comics, games, podcasts.
Single user. Local-first: the library lives in the browser's `localStorage`, and (when signed in) syncs in the
background with Supabase so phone, PC and the Fire TV share one library (see "Sync" below). JSON export/import
is still the backup. Long-term goal: an installable app (PWA or React Native/Expo).
Plan for sync, the TV feed and importers: `docs/sync-and-import-plan.md`.
Keep the data layer framework-agnostic (`src/lib/*` has no React) so it can move with us.

The owner is new to development and works on **Windows with Git Bash**. Give explicit commands and explain tradeoffs.

## Stack

- Vite + React 19 + TypeScript (strict, `verbatimModuleSyntax` → use `import type`)
- Tailwind CSS v4 via `@tailwindcss/vite` (config lives in `src/index.css`, no tailwind.config.js)
- `lucide-react` icons, `recharts` charts
- `vite-plugin-singlefile` only for `npm run build:single` (one self-contained `dist/index.html` for hosting previews)

## Commands

| Command | What it does |
|---|---|
| `npm install` | install dependencies (first time) |
| `npm run dev` | dev server at http://localhost:5173 |
| `npm run typecheck` | TypeScript check |
| `npm test` | all unit tests (ranking engine, API handler, lookup parsers) — no network needed |
| `npm run build` | production build to `dist/` |
| `npm run build:single` | same, but inlined into a single `dist/index.html` |

## File map

```
api/
  index.ts                 Server step for online lookups: /api/<provider>/… → real API with key attached.
                           ONE self-contained file: it is the Vercel serverless function (default fetch export)
                           and vite.config.ts also plugs its handleMediaApi() into the dev/preview server.
vercel.json                Vercel config: Vite build → dist, rewrite /api/(.+) → /api?route=$1
.env.example               Template for .env.local (TMDB_TOKEN, METRON_*, optional RAWG_API_KEY, COMICVINE_API_KEY)
src/
  types.ts                 MediaItem, Category, Status, Tier, LibraryData, View
  App.tsx                  Shell: header tabs (desktop), bottom nav + FAB (mobile), modal state
  index.css                Tailwind import + small utilities (field, label, card, btn-*)
  lib/
    categories.ts          Per-category config: label, icon, chart color, allowed statuses, progress units
    ranking.ts             Pure ranking engine (tiers → bands, binary search, fractional scores, queue)
    storage.ts             localStorage load/save, normalizeItem() (schema coercion), ids, todayISO
    backup.ts              Export file shape, download, parse/validate import
    tombstones.ts          Syncable deletes (deletedAt), liveOnly, merge (newest wins), replace, purge
    sync.ts                Sync engine: pull by server_seq, push dirty (shadow map); Remote/Local interfaces
    cloud.ts               Supabase client (VITE_SUPABASE_*), Remote implementation, email link/code sign-in
    dates.ts               Range filters (month/quarter/year/all) and date labels
    series.ts              Episode/issue helpers: makeEntry, findEntry, progressAfterLogging, ordering
    lookup.ts              Client lookups: search per category, TV details, episode/issue/RSS titles; pure parsers
    sample.ts              Demo data for an empty library
  store/LibraryContext.tsx Library state (items + entries; views get live records only) + UiCtx (openLog/…)
  store/SyncContext.tsx    Runs sync in the background (sign-in, focus, online, 5 min, 3 s after edits); status
  components/SyncCard.tsx  "Sync across devices" card on Import / Export
supabase/schema.sql        Tables, row-level security, push_records(): run once in the Supabase SQL editor
docs/supabase-setup.md     The owner's one-time Supabase + Vercel setup steps
  store/titles.ts          fillEntryTitles(): background fill of blank episode/issue titles after logging
  store/targets.ts         resolveTarget(): turns a RankTarget into display info + its comparison pool
  components/
    ui.tsx                 CoverArt (with styled fallback), CategoryBadge, ScorePill, Modal, Pills, EmptyState
    MediaCard.tsx          List card with progress bar, quick +1 / Finished actions, rank link
    LogMediaModal.tsx      Add/edit form; fields change by category; saving as Completed opens ranking
    RankModal.tsx          Tier pick → head-to-head comparisons → result; works on items OR episodes/issues
    ScoreEditor.tsx        Manual decimal fine-tune with rank preview, Re-rank, Clear (items or entries)
    LookupPicker.tsx       "Search <source>" button + results list inside LogMediaModal
    DataSources.tsx        Import / Export card: which sources are connected, how to add keys
    SeriesModal.tsx        A show's/comic's/podcast's episodes or issues: log, leaderboard, rank/rate
    BingeModal.tsx         "Binged" (TV/comics): log a range, tap a tier per episode, then compare back to back
    EpisodeRater.tsx       Direct 0–5 star rating for a podcast episode (no comparisons)
  views/
    InProgress.tsx         In-progress items + "Caught Up · Ongoing" series + "Up Next" (planned)
    Library.tsx            Search, category/status filters, sort
    Rankings.tsx           Unranked Queue banner, per-category leaderboard, unranked list, ongoing series (TV/comics)
    Stats.tsx              Donut by category with range pills + month-grouped timeline
    Backup.tsx             Export (download / copy), import (file / paste, merge or replace), clear
scripts/                   Node tests (--experimental-strip-types) + fixtures/lookup.ts sample API responses
```

## Data schema

Storage key: `media-tracker:v1` → `LibraryData`

```ts
interface LibraryData { version: 1; items: MediaItem[]; entries: SubEntry[]; lastExportedAt: string | null }

interface MediaItem {
  id: string                 // uuid
  title: string
  coverUrl: string           // '' → styled fallback card (category gradient + icon + title)
  category: 'movie' | 'tv' | 'book' | 'comic' | 'game' | 'podcast'
  status: 'planned' | 'in_progress' | 'completed' | 'dropped'
  startDate: string | null       // YYYY-MM-DD
  completionDate: string | null  // YYYY-MM-DD (auto-set to today when marked Completed)
  notes: string
  rating: number | null      // 0.00–5.00, 2 decimals; null = unranked
  provisional: boolean       // true = rough score from a skipped comparison; still in Unranked Queue
  tier: 'great' | 'good' | 'fine' | 'bad' | null
  progress: { current: number | null; total: number | null; season: number | null; unit: 'Chapter' | 'Level' }
  seriesEnded: boolean       // TV/comics: no more episodes/issues coming
  rssUrl: string             // podcasts only
  meta: MediaMeta | null     // set when filled from an online source; null = hand-entered
  createdAt: string; updatedAt: string  // ISO timestamps
  deletedAt: string | null   // set = deleted (kept hidden so the delete syncs); SubEntry has it too
}

// One episode (TV) or issue (comic). Ranked ONLY against siblings with the same parentId.
interface SubEntry {
  id: string; parentId: string     // parent MediaItem id
  season: number | null            // TV only
  number: number; title: string
  rating: number | null; provisional: boolean; tier: Tier | null
  date: string | null; notes: string
  createdAt: string; updatedAt: string
}
```

```ts
interface MediaMeta {
  source: 'tmdb' | 'openlibrary' | 'metron' | 'steam' | 'itunes'   // (+ legacy 'comicvine' | 'rawg')
  sourceId: string; year: number | null; creator: string; description: string; url: string
  seasons?: { n: number; episodes: number }[]   // TV only (specials/season 0 dropped)
}
```

### Online lookups

| Category | Source | Credentials (Vercel env / .env.local) | Fills |
|---|---|---|---|
| movie, tv | TMDB | `TMDB_TOKEN` (or `TMDB_API_KEY`) | poster, year, overview; TV: network, seasons, ended → `seriesEnded`, episode titles |
| book | Open Library | none | cover, author, first-published year |
| comic | Metron + Comic Vine, topped up by Open Library | `METRON_USERNAME` + `METRON_PASSWORD` (HTTP Basic, server-side); optional `COMICVINE_API_KEY` | series, start year, publisher, issue count → `progress.total`, cover (Metron: first issue's), status → `seriesEnded` (Metron); issue titles (Comic Vine only). Open Library collected editions are added when the comic sources return < 3 results or aren't set up. |
| game | Steam store search + RAWG | none; optional `RAWG_API_KEY` | Steam: portrait library art (falls back to header art via `steamFallbackCover`), platforms, Metascore — PC/Steam catalog only. RAWG adds console games, release year. |
| podcast | iTunes Search | none | artwork, host, episode count, `rssUrl`; episode titles from the RSS feed |

**Sources stack.** `SOURCES_FOR` lists each category's sources best-first. `searchMedia` queries every configured
one in parallel (`settled`: a failing source contributes nothing) and `mergeResults` interleaves them, folding
duplicates (same normalized title, same year when both know it) into one entry: the higher-priority source keeps
the link/meta, missing cover/total/year/creator are borrowed from the other copy. RAWG and Comic Vine are
optional extras because their signups are painful. Metron allows ~20 requests/min, so comic search waits twice
as long after typing. IGDB (Twitch login + 2FA) remains the upgrade path for fuller console coverage.

- The browser only ever calls our own `/api/*`. `api/index.ts` adds keys (and Basic auth for Metron), a 10-minute cache, and `/api/status` (which providers have keys).
- **The hosted claude.ai preview has no server step and blocks outside requests and images**, so lookups and
  remote covers only work when running locally (`npm run dev` / `npm run preview`) or on real hosting.
  `getLookupStatus()` returns null there and the UI hides search with a short note.
- Picking a result fills title, cover, `meta`, totals, `seriesEnded` (TV) and `rssUrl` (podcasts); notes are never touched.
- Episode/issue titles are fetched in the background after logging (+1, Binged, Log on the series page) and only fill
  blank titles (`setEntryTitles`). Season changes use `meta.seasons` for the episode count.
- Hosting: Vercel (free Hobby). Code goes to a GitHub repo (uploaded via the web UI — the owner has no local
  Node setup), Vercel imports the repo, keys go in Vercel Environment Variables. `npx vercel build` was used to
  confirm the function compiles and routes `/api/status`. Keep `api/index.ts` free of local imports.
- The /api proxy is open to anyone who finds the site URL (quota risk only; no user data server-side). If that
  matters later, add a shared-secret check or Vercel password protection.
- Attribution: sources ask to be credited; the Data sources card links them.

### Podcast rules

- Podcasts are NOT ranked head-to-head. "+1 Episode" (or the podcast's Episodes page) logs a `SubEntry`
  and opens `EpisodeRater` for a direct 0–5 score (stars with halves + 0.05 slider).
- The podcast's `rating` is always the average of its rated episodes (2 decimals). `syncPodcastRatings()`
  in `lib/series.ts` runs inside the store's `setData` wrapper on every change, so it can't drift.
- Podcasts are on the leaderboard as soon as they have a rated episode (any status) — see `onLeaderboard()`.
  They never enter the comparison pool or the Unranked Queue (`poolEligible()` excludes them).

### Series rules (TV shows and comics)

- Episodes/issues are logged as `SubEntry` records (via "+1 Episode/Issue" on a card, which also opens
  the ranking prompt, or from the series' Episodes/Issues modal) and ranked within their series.
- **Binged**: log a range at once (`BingeModal`), tap a tier per new/unranked one, then RankModal runs the
  comparisons back to back. A `RankTarget` with `tier` set skips the tier screen (once; Back still reaches it).
- A series joins its category leaderboard only when `status === 'completed' && seriesEnded` — see
  `poolEligible()` in `ranking.ts`. `isFinished()` (completed, and ended for series) drives Stats/Timeline.
- Completed but not ended = **"Caught up"**: shown on In Progress, no category rank. Logging a new episode
  flips it back to in progress; "Series ended" makes it eligible and opens ranking. When ranking a series,
  the tier screen shows its episode/issue average as a hint (it does not set the score).
- Deleting a series deletes its entries. Entries whose parent is missing are dropped on load/import.

Progress fields by category:

| Category | Statuses | Progress meaning |
|---|---|---|
| Movie | planned ("Want to Watch"), completed, dropped | none |
| TV Show | all four | `season` = Current Season, `current` = Current Episode, `total` = Total Episodes |
| Book | all four | `current`/`total` chapters |
| Comic | all four | `current`/`total` issues |
| Game | all four | `current`/`total` with `unit` toggle Chapter or Level |
| Podcast | all four | `current` = Episodes Listened, `total` = Total Episodes, plus `rssUrl` |

There is deliberately no "On Hold" status; on hold = Dropped until picked back up.
"planned" is shown with category wording (Want to Read / Play / Listen / Watch).

Backup file: `{ app: 'media-tracker', version: 1, exportedAt, itemCount, items: MediaItem[], entries: SubEntry[] }`.
Older backups without `entries` still import.
Import also accepts a bare array. Every item is passed through `normalizeItem()`, so old or partial
data is coerced rather than rejected. **When the schema changes, update `normalizeItem()` so older
backups still import**, and bump `version` only for breaking changes.

## Sync rules (keep these true)

- **Every change to a record bumps its `updatedAt`**, including side effects (re-spaced neighbor scores,
  background title fills). A change without a new `updatedAt` never reaches other devices.
- **Never remove a record**: delete = `deletedAt` + new `updatedAt` (`lib/tombstones.ts`). Views only ever see
  live records (`liveOnly`). Markers are purged after 90 days (`TOMBSTONE_DAYS`).
- Newest `updatedAt` wins per whole record, on the server (`push_records`) and locally (`mergeRecords`).
- Derived values (podcast rating = episode average) are recomputed on every device, not trusted from sync.
- `src/lib/sync.ts` and everything it imports must stay React-free and use `.ts` import extensions, so
  `scripts/test-sync.ts` runs in plain Node against a fake server.
- The publishable Supabase key is public by design (row-level security protects data). The secret /
  service-role key must never be in a `VITE_` variable or the browser bundle.

## Ranking engine (`src/lib/ranking.ts`)

1. **Tier prompt** when an item is marked Completed (or Rank / Re-rank is clicked):
   Great 4.00–5.00 (seed 4.50), Good 3.00–3.99 (3.50), Fine 2.00–2.99 (2.50), Bad 0.00–1.99 (1.50).
   "Skip for now" here leaves `rating: null` (unranked).
2. **Binary search** against other scored members of the same *pool* and band, best first.
   Pool = `poolEligible` items of the same category (never podcasts), or for an episode/issue its siblings in the
   same series. The engine is generic over `Rankable`; `store/targets.ts` builds the pool.
   The first pivot is the most recently touched *provisional* item in the band if there is one,
   so unranked items get resolved as new ones come in; otherwise the median of the remaining window.
3. **Score** = midpoint of the neighbor above and below (band ceiling / floor at the ends), rounded
   to 2 decimals. If there's no room, `respace()` spreads every item in the band evenly (order kept).
4. **Tie** copies the pivot's score. **Skip** mid-comparison places it at the middle of the remaining
   window and sets `provisional: true`.
5. After a comparison that started against a provisional item, the result screen offers "Rank it now too".
6. **Unranked Queue** = leaderboard-eligible items with `rating == null || provisional`, across all
   categories (banner on Rankings + badge on the tab). Unranked episodes/issues are shown per series instead
   (with a count on the Rankings tab).
7. Manual edit (click any score) sets the exact value, `provisional: false`, and re-derives the tier.

## Look & feel: subtle worm theme

App name **Wormhole**. Green accent (`green-500`, dark text on green buttons). Worm pieces live in
`src/components/worm.tsx` and are decoration only (text equivalents always nearby):
- `WormProgress`: segmented worm progress bar; one segment per episode/issue/level (max 24, scaled beyond).
  Movies (and anything without a total) are one-offs: a short worm that's all grey until completed, then all
  green. Books with a chapter count get segments like everything else. Newly filled
  segments "pop". Replaces the old flat progress bar on cards.
- `WormLoader` (wiggling worm, replaces spinners), `WormPeek` (worm out of a book on every EmptyState),
  `BingeWormIcon` (worm with a full belly on Binged buttons), `RankWorm` (#1–#3 on leaderboards drawn as
  worms bent into the digit, #1 with a crown), `TabWorm` (selected-tab indicator: slides along the mobile
  tab bar, sits under the active desktop tab), `WormholeLogo` (see Brand below).
- Wording stays plain and generic on purpose ("Library", "In Progress", etc.). No worm puns in labels.
- Animations live in index.css (`worm-pop`, `worm-wiggle`, `worm-bob`, `worm-crawl`) and are disabled under
  `prefers-reduced-motion`.
- Storage key (`media-tracker:v1`) and backup `app` id (`media-tracker`) were kept on rename so old data and
  backups still load. Backup files are now named `wormhole-backup-YYYY-MM-DD.json`.

### Brand + themes (Project Worms style)

Follows the projectworms.com brand kit: charcoal `#202729`, warm cream `#F5F4F0`, Baloo 2 headings
(`font-display`, applied to h1–h3) and Montserrat body, both self-hosted via @fontsource (no Google requests).
Wormhole keeps **green** where the brand uses orange. Motifs, used sparingly: the segmented `.worm-divider`
under page titles and one faint curved worm path behind the page (`WormPathBackdrop` in App.tsx).
- **Dark / light / follow-device** switch in the header (`src/lib/theme.ts`, key `wormhole:theme`, per browser,
  not synced). index.html applies it before first paint; keep the two in sync.
- How theming works: in `index.css`, Tailwind's `zinc-*` scale and the 200–400 text shades of green/emerald/
  amber/red/sky point at `--wh-*` variables that flip with `<html data-theme>`. Components keep using plain
  `bg-zinc-900`, `text-green-300` etc. and render correctly in both themes. Don't hardcode hex greys in
  components; for things that never flip use `ink` (dark text on green), `chrome`/`chrome-line`/`cream`
  (the always-charcoal header and tab bar). Category badge text uses `--cat-<key>` variables.
- `WormholeLogo` is the brand mascot style (outlined body, shine, ring marks, big eyes) curled around the hole
  on a charcoal tile; public/favicon.svg is the same drawing.

### Owner-only and other users

Anyone may sign in and get their own private synced library (RLS). The Search setup card shows only when
`useSync().isOwner` (Supabase `app_metadata.wormhole_owner = true`, set by SQL, see docs/supabase-setup.md;
always true on a copy without Supabase configured). It's cosmetic: provider keys only ever live server-side.
`/api` limits each IP to `RATE_MAX` lookups per minute and the RSS proxy refuses localhost/private addresses.

### Installable app (PWA)

`vite-plugin-pwa` (config in vite.config.ts, skipped for `build:single`) writes the manifest and a Workbox
service worker: the app's own files are precached (opens instantly and offline), fonts are cached on first
use, `/api` and Supabase always hit the network. New versions install in the background and apply on the
next open. Icons in public/ are generated from public/favicon.svg by `npm run icons` (sharp); rerun it after
changing the logo. In the installed app, emailed sign-in links open in the browser instead, so SyncCard
tells people to use the 6-digit code there. `html, body { overflow-x: clip }` plus `min-w-0` on cards keeps
long titles from making the page side-scroll on phones.

## Conventions

- Dark only. Surfaces: zinc-950 page, zinc-900 cards, green-500 accent (dark text on green buttons).
- Category chart colors (fixed order, validated for CVD on the dark surface):
  movie #3987e5, tv #d95926, book #199e70, comic #c98500, game #d55181, podcast #9085e9 (green is reserved for the app accent).
  Never re-order or reuse these for other meanings.
- Mobile first: bottom tab bar + floating "+" below `sm`, top tabs + header button above.
- `localStorage` access is always wrapped in try/catch; `saveOk` surfaces write failures in the Backup tab.

## Ideas / next steps

- Bulk "find covers for my existing entries" (careful: needs a confirm step per match)
- PWA manifest so the Vercel site installs cleanly on a phone
- PWA manifest + service worker so it installs on a phone
- Hosting (Vercel/Netlify/GitHub Pages) and later a synced backend (e.g. Supabase) behind the same `MediaItem` shape
- Podcast RSS fetch to auto-fill total episodes
- Maybe: per-series toggle to stop auto-opening the ranking prompt on +1 Episode
