-- Wormhole sync: run this once in Supabase → SQL Editor → New query → Run.
-- Safe to run again (everything is "if not exists" / "or replace").
--
-- Each row holds one whole record (a MediaItem or a SubEntry) as JSON in `data`, owned by the signed-in user.
-- Row-level security means a user can only ever see and change their own rows; the public key in the website
-- can't read anyone's data without a signed-in session.
--
-- Sync rules (see src/lib/sync.ts):
--   * Push goes through push_records(): a row is only overwritten by a NEWER copy (updatedAt), so an
--     out-of-date device can never undo newer changes.
--   * Every write gets a fresh server_seq from one sequence. Devices pull "everything after the last
--     server_seq I saw", so a device with a wrong clock still never misses a change.
--   * Deletes are rows with deleted_at set (never removed), so they reach every device.

create sequence if not exists public.sync_seq;

create table if not exists public.items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint      not null default nextval('public.sync_seq'),
  primary key (user_id, id)
);

create table if not exists public.entries (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint      not null default nextval('public.sync_seq'),
  primary key (user_id, id)
);

create index if not exists items_user_seq   on public.items   (user_id, server_seq);
create index if not exists entries_user_seq on public.entries (user_id, server_seq);

-- Fresh server_seq on every update too (the default only covers inserts).
create or replace function public.bump_server_seq() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_seq := nextval('public.sync_seq');
  return new;
end $$;

drop trigger if exists items_seq on public.items;
create trigger items_seq before update on public.items
  for each row execute function public.bump_server_seq();
drop trigger if exists entries_seq on public.entries;
create trigger entries_seq before update on public.entries
  for each row execute function public.bump_server_seq();

-- Row-level security: own rows only. No delete policy: records are never removed, only marked deleted.
alter table public.items   enable row level security;
alter table public.entries enable row level security;

drop policy if exists "own items read"     on public.items;
drop policy if exists "own items insert"   on public.items;
drop policy if exists "own items update"   on public.items;
drop policy if exists "own entries read"   on public.entries;
drop policy if exists "own entries insert" on public.entries;
drop policy if exists "own entries update" on public.entries;

create policy "own items read"     on public.items   for select to authenticated using ((select auth.uid()) = user_id);
create policy "own items insert"   on public.items   for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own items update"   on public.items   for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own entries read"   on public.entries for select to authenticated using ((select auth.uid()) = user_id);
create policy "own entries insert" on public.entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own entries update" on public.entries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.items, public.entries from anon;
grant select, insert, update on public.items, public.entries to authenticated;
grant usage on sequence public.sync_seq to authenticated;

-- Push a batch: [{ "id": "...", "data": {...whole record...} }, ...]. Runs as the caller, so RLS applies.
-- Newest-wins: an existing row is only replaced when the incoming record's updatedAt is later.
-- Returns how many rows were written (older copies are skipped silently; the next pull fixes the sender).
create or replace function public.push_records(tbl text, records jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  n integer;
begin
  if tbl not in ('items', 'entries') then
    raise exception 'unknown table %', tbl;
  end if;
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if jsonb_typeof(records) <> 'array' or jsonb_array_length(records) > 500 then
    raise exception 'records must be an array of at most 500';
  end if;
  execute format($q$
    insert into public.%1$I as t (user_id, id, data, updated_at, deleted_at)
    select auth.uid(), r->>'id', r->'data',
           (r->'data'->>'updatedAt')::timestamptz,
           nullif(r->'data'->>'deletedAt', '')::timestamptz
    from jsonb_array_elements($1) as r
    where coalesce(r->>'id', '') <> '' and r->'data'->>'updatedAt' is not null
    on conflict (user_id, id) do update
      set data = excluded.data, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
      where t.updated_at < excluded.updated_at
  $q$, tbl) using records;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.push_records(text, jsonb) from public, anon;
grant execute on function public.push_records(text, jsonb) to authenticated;
