-- A history removed stays removed. Removing a visit or clearing a span deleted rows and kept no
-- trace, so a copy still on its way (a phone that held the visit offline, the site's last report
-- as a page closed) inserted it again under its own id. The account now remembers what it let go:
-- a visit's or a search's id alone, never what it was, and a clear's span as a boundary, each for
-- as long as a device may hold a copy offline (`history_memory`), and gone with the account.

create table public.history_forgotten (
  user_id uuid not null references auth.users (id) on delete cascade,
  what text not null check (what in ('reading', 'searches')),
  id uuid not null,
  forgotten_at timestamptz not null default now(),
  primary key (user_id, what, id)
);
alter table public.history_forgotten enable row level security;
revoke all on public.history_forgotten from anon, authenticated;
comment on table public.history_forgotten is 'The ids of visits and searches a member removed, without what they were, so a late copy is not kept again; kept for history_memory().';

create table public.history_cleared (
  user_id uuid not null references auth.users (id) on delete cascade,
  what text not null check (what in ('reading', 'searches')),
  -- Null for everything; else the start of the span cleared, which ran up to `cleared_at`.
  since timestamptz,
  cleared_at timestamptz not null default now()
);
create index history_cleared_user_idx on public.history_cleared (user_id, what, cleared_at desc);
alter table public.history_cleared enable row level security;
revoke all on public.history_cleared from anon, authenticated;
comment on table public.history_cleared is 'Each span of history a member cleared, as a boundary: a late copy of what it covered is not kept again; kept for history_memory().';

-- How long what was let go is remembered: longer than a device is expected to hold a copy
-- offline, and no longer, since even an id is something kept.
create function public.history_memory() returns interval
  language sql immutable set search_path = '' as $$ select interval '90 days' $$;
revoke all on function public.history_memory() from public, anon, authenticated;

/*
 * When a visit's copy arrives for an id the account does not hold: null to keep it as it came,
 * 'infinity' to refuse it (removed, or wholly inside a span cleared since), or the moment a clear
 * that covered its start ended, from which a visit still open then is kept as begun again. A
 * visit begun at the very moment of a clear is a new one, not one the clear covered.
 */
create function public.history_reading_cut(p_user uuid, p_id uuid, p_started timestamptz, p_last timestamptz)
  returns timestamptz
  language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.history_forgotten f
      where f.user_id = p_user and f.what = 'reading' and f.id = p_id) then 'infinity'::timestamptz
    else (select max(c.cleared_at) from public.history_cleared c
      where c.user_id = p_user and c.what = 'reading' and c.cleared_at > p_started
        and (c.since is null or least(p_last, c.cleared_at) >= c.since))
  end
$$;
revoke all on function public.history_reading_cut(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

create function public.history_search_refused(p_user uuid, p_id uuid, p_searched timestamptz)
  returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.history_forgotten f
      where f.user_id = p_user and f.what = 'searches' and f.id = p_id)
    or exists (select 1 from public.history_cleared c
      where c.user_id = p_user and c.what = 'searches' and c.cleared_at > p_searched
        and (c.since is null or p_searched >= c.since))
$$;
revoke all on function public.history_search_refused(uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.record_reading(p_id uuid, p_kind text, p_ref text,
  p_started_at timestamptz, p_last_at timestamptz, p_seconds integer, p_progress real default null,
  p_reached text default null, p_listened boolean default false, p_client text default 'web',
  p_began text default null)
  returns boolean
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  fresh boolean;
  started timestamptz := least(coalesce(p_started_at, now()), now());
  last timestamptz := greatest(least(coalesce(p_last_at, now()), now()), least(coalesce(p_started_at, now()), now()));
  seconds integer := least(greatest(coalesce(p_seconds, 0), 0), 86400);
  cut timestamptz;
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if public.history_paused(me) then return false; end if;
  -- A copy of a visit the account does not hold may be one the member let go.
  if not exists (select 1 from public.reading_history h where h.id = p_id and h.user_id = me) then
    cut := public.history_reading_cut(me, p_id, started, last);
    if cut is not null then
      if last <= cut then return false; end if;
      -- Open when the clear came: only what was read after it is kept.
      seconds := least(seconds, greatest(floor(extract(epoch from last - cut)), 0)::integer);
      started := cut;
    end if;
  end if;
  insert into public.reading_history as h
    (id, user_id, kind, ref, started_at, last_at, seconds, progress, reached, began, listened, client)
  values (p_id, me, p_kind, p_ref, started, last, seconds,
    p_progress, nullif(p_reached, ''), nullif(p_began, ''), coalesce(p_listened, false),
    coalesce(p_client, 'web'))
  on conflict (id) do update set
    last_at = greatest(h.last_at, excluded.last_at),
    seconds = greatest(h.seconds, excluded.seconds),
    progress = greatest(h.progress, excluded.progress),
    reached = case when excluded.progress is not null
      and excluded.progress >= coalesce(h.progress, 0) then coalesce(excluded.reached, h.reached)
      else coalesce(h.reached, excluded.reached) end,
    -- Where it began only ever goes back: a sura's lowest verse seen, else the first given.
    began = case when h.began ~ '^[0-9]{1,4}$' and excluded.began ~ '^[0-9]{1,4}$'
      then least(h.began::integer, excluded.began::integer)::text
      else coalesce(h.began, excluded.began) end,
    listened = h.listened or excluded.listened
  where h.user_id = me
  returning (xmax = 0) into fresh;
  -- Trimmed only as a new visit comes, never as one grows, and by asking whether a visit stands
  -- past the cap rather than counting them all, so a long history costs a save nothing.
  if fresh and exists (
    select 1 from public.reading_history where user_id = me order by last_at desc offset 50000
  ) then
    delete from public.reading_history where id in (
      select id from public.reading_history where user_id = me
      order by last_at desc offset 50000);
  end if;
  return true;
end;
$$;

create or replace function public.record_search(p_id uuid, p_query text, p_scope text default '',
  p_searched_at timestamptz default null, p_opened text default null, p_client text default 'web')
  returns boolean
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  fresh boolean;
  searched constant timestamptz := least(coalesce(p_searched_at, now()), now());
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if public.history_paused(me) then return false; end if;
  if not exists (select 1 from public.search_history s where s.id = p_id and s.user_id = me)
    and public.history_search_refused(me, p_id, searched) then
    return false;
  end if;
  insert into public.search_history as s (id, user_id, query, scope, searched_at, opened, client)
  values (p_id, me, btrim(p_query), coalesce(p_scope, ''), searched, nullif(p_opened, ''),
    coalesce(p_client, 'web'))
  on conflict (id) do update set opened = coalesce(excluded.opened, s.opened)
  where s.user_id = me
  returning (xmax = 0) into fresh;
  if fresh and exists (
    select 1 from public.search_history where user_id = me order by searched_at desc offset 10000
  ) then
    delete from public.search_history where id in (
      select id from public.search_history where user_id = me
      order by searched_at desc offset 10000);
  end if;
  return true;
end;
$$;

create or replace function public.forget_history(p_what text, p_since timestamptz default null)
  returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if p_what not in ('reading', 'searches', 'all') then
    raise exception 'no such history' using errcode = '22023';
  end if;
  if p_what in ('reading', 'all') then
    delete from public.reading_history
    where user_id = me and (p_since is null or last_at >= p_since);
    insert into public.history_cleared (user_id, what, since) values (me, 'reading', p_since);
  end if;
  if p_what in ('searches', 'all') then
    delete from public.search_history
    where user_id = me and (p_since is null or searched_at >= p_since);
    insert into public.history_cleared (user_id, what, since) values (me, 'searches', p_since);
  end if;
  -- What was let go longer ago than any copy is held is let go itself, and a clear of
  -- everything covers each removal before it.
  delete from public.history_cleared where user_id = me and cleared_at < now() - public.history_memory();
  delete from public.history_forgotten f where f.user_id = me
    and (f.forgotten_at < now() - public.history_memory()
      or (p_since is null and (p_what = 'all' or f.what = p_what)));
end;
$$;

create or replace function public.forget_history_entry(p_what text, p_id uuid)
  returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if p_what = 'reading' then
    delete from public.reading_history where user_id = me and id = p_id;
  elsif p_what = 'searches' then
    delete from public.search_history where user_id = me and id = p_id;
  else
    raise exception 'no such history' using errcode = '22023';
  end if;
  insert into public.history_forgotten (user_id, what, id) values (me, p_what, p_id)
  on conflict (user_id, what, id) do update set forgotten_at = now();
  delete from public.history_forgotten where user_id = me and forgotten_at < now() - public.history_memory();
end;
$$;
