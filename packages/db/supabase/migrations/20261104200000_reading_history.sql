-- History: what a person has read and searched, on the site and in the app alike, so they can find
-- their way back (docs/Features/history.md). A visit is a stretch of real reading of one thing
-- (a sura, a verse, an appendix, the introduction, a Library work), counted by the clients only once
-- it has held the reader, and grown as they stay: its active seconds, how far they reached, and
-- whether they listened. A search is one the person ran. Private runtime data: only its owner reads
-- it, every write goes through the functions below, and the clients make each visit's id, so a
-- visit kept on a phone or in a browser before signing in merges up as itself.

create table public.reading_history (
  id uuid primary key default public.uuid7(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('chapter', 'verse', 'appendix', 'introduction', 'work')),
  ref text not null,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  seconds integer not null default 0 check (seconds between 0 and 86400),
  progress real check (progress between 0 and 1),
  reached text check (char_length(reached) <= 40),
  listened boolean not null default false,
  client text not null default 'web' check (client in ('web', 'ios')),
  check (last_at >= started_at),
  -- As bookmarks' references are written; the introduction has no number of its own.
  constraint reading_history_ref_check check (
    case kind
      when 'verse' then
        case when ref ~ '^[1-9][0-9]{0,2}:[1-9][0-9]{0,2}$'
          then split_part(ref, ':', 1)::integer between 1 and 114 else false end
      when 'chapter' then
        case when ref ~ '^[1-9][0-9]{0,2}$' then ref::integer between 1 and 114 else false end
      when 'appendix' then ref ~ '^[1-9][0-9]{0,2}$'
      when 'introduction' then ref = 'introduction'
      when 'work' then ref ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(ref) <= 200
      else false
    end
  )
);

create index reading_history_user_last_idx on public.reading_history (user_id, last_at desc);

comment on table public.reading_history is
  'Each account''s reading: a visit a client counted once it held the reader, with its active seconds, how far it reached and whether it was listened to. Private runtime data: only its owner reads it, and it writes through record_reading, forget_history and forget_history_entry.';
comment on column public.reading_history.reached is
  'Where the reader got to, in the thing''s own terms, to resume there: a sura''s verse number, a work''s "page:34" or "t:1234".';

create table public.search_history (
  id uuid primary key default public.uuid7(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  query text not null check (char_length(btrim(query)) between 1 and 200),
  scope text not null default '' check (scope ~ '^[a-z-]{0,40}$'),
  searched_at timestamptz not null default now(),
  opened text check (char_length(opened) <= 300 and opened ~ '^/'),
  client text not null default 'web' check (client in ('web', 'ios'))
);

create index search_history_user_searched_idx on public.search_history (user_id, searched_at desc);

comment on table public.search_history is
  'Each account''s searches as it ran them, with the result it opened where it opened one. Private runtime data: only its owner reads it, and it writes through record_search, forget_history and forget_history_entry.';

alter table public.reading_history enable row level security;
alter table public.search_history enable row level security;
create policy "Members read their own reading" on public.reading_history
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Members read their own searches" on public.search_history
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.reading_history, public.search_history to authenticated;
grant all on public.reading_history, public.search_history to service_role;

-- Pausing history is the person's own setting, kept with the rest of their choices.
alter table public.preferences drop constraint preferences_key_check;
alter table public.preferences add constraint preferences_key_check
  check (key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$' or key in ('practice.midpoint', 'history.paused'));

create or replace function public.set_preference(p_key text, p_value jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account' using errcode = '42501'; end if;
  if p_key is null or not (
    p_key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$'
    or (p_key in ('practice.midpoint', 'history.paused') and jsonb_typeof(p_value) = 'boolean')
  ) then
    raise exception 'no such setting' using errcode = '22023';
  end if;
  if not exists (select 1 from public.preferences where user_id = me and key = p_key) then
    perform pg_advisory_xact_lock(hashtext('set_preference:' || me::text));
    if (select count(*) from public.preferences where user_id = me) >= 100 then
      raise exception 'one hundred settings' using errcode = '54000';
    end if;
  end if;
  insert into public.preferences (user_id, key, value)
  values (me, p_key, p_value)
  on conflict (user_id, key) do update
    set value = excluded.value, updated_at = now();
end;
$$;

-- Whether the person has paused their history: nothing new is kept while it is.
create function public.history_paused(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.preferences
    where user_id = p_user and key = 'history.paused'), false);
$$;
revoke execute on function public.history_paused(uuid) from public, anon, authenticated;

/*
 * Keeps a visit, or grows the one kept under its id: its last moment, its active seconds and how
 * far it reached only ever grow, and it was listened to once it was. The client sends a visit's
 * totals each time, so a repeat or a late send changes nothing it should not. Times ahead of now
 * are taken as now. False, and nothing kept, while history is paused. An account keeps its latest
 * 5,000 visits; older ones go as new ones come.
 */
create function public.record_reading(
  p_id uuid, p_kind text, p_ref text, p_started_at timestamptz, p_last_at timestamptz,
  p_seconds integer, p_progress real default null, p_reached text default null,
  p_listened boolean default false, p_client text default 'web'
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  started constant timestamptz := least(coalesce(p_started_at, now()), now());
  last constant timestamptz := greatest(least(coalesce(p_last_at, now()), now()), started);
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if public.history_paused(me) then return false; end if;
  insert into public.reading_history as h
    (id, user_id, kind, ref, started_at, last_at, seconds, progress, reached, listened, client)
  values (p_id, me, p_kind, p_ref, started, last, least(greatest(coalesce(p_seconds, 0), 0), 86400),
    p_progress, nullif(p_reached, ''), coalesce(p_listened, false), coalesce(p_client, 'web'))
  on conflict (id) do update set
    last_at = greatest(h.last_at, excluded.last_at),
    seconds = greatest(h.seconds, excluded.seconds),
    progress = greatest(h.progress, excluded.progress),
    reached = case when excluded.progress is not null
      and excluded.progress >= coalesce(h.progress, 0) then coalesce(excluded.reached, h.reached)
      else coalesce(h.reached, excluded.reached) end,
    listened = h.listened or excluded.listened
  where h.user_id = me;
  -- Trimmed now and then rather than on every write: past the cap by a hundred, back to it.
  if (select count(*) from public.reading_history where user_id = me) > 5100 then
    delete from public.reading_history where id in (
      select id from public.reading_history where user_id = me
      order by last_at desc offset 5000);
  end if;
  return true;
end;
$$;
comment on function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text) is
  'Keeps or grows one of the signed-in person''s reading visits; false while their history is paused.';

/*
 * Keeps a search the person ran, or the result it opened, under the id the client made. False,
 * and nothing kept, while history is paused. An account keeps its latest 2,000 searches.
 */
create function public.record_search(
  p_id uuid, p_query text, p_scope text default '', p_searched_at timestamptz default null,
  p_opened text default null, p_client text default 'web'
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if public.history_paused(me) then return false; end if;
  insert into public.search_history as s (id, user_id, query, scope, searched_at, opened, client)
  values (p_id, me, btrim(p_query), coalesce(p_scope, ''),
    least(coalesce(p_searched_at, now()), now()), nullif(p_opened, ''), coalesce(p_client, 'web'))
  on conflict (id) do update set opened = coalesce(excluded.opened, s.opened)
  where s.user_id = me;
  if (select count(*) from public.search_history where user_id = me) > 2100 then
    delete from public.search_history where id in (
      select id from public.search_history where user_id = me
      order by searched_at desc offset 2000);
  end if;
  return true;
end;
$$;
comment on function public.record_search(uuid, text, text, timestamptz, text, text) is
  'Keeps one of the signed-in person''s searches, or the result it opened; false while their history is paused.';

/*
 * Forgets the person's reading, searches or both ('reading', 'searches', 'all'), since a moment
 * (the last hour, today) or, without one, all of it.
 */
create function public.forget_history(p_what text, p_since timestamptz default null) returns void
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
  end if;
  if p_what in ('searches', 'all') then
    delete from public.search_history
    where user_id = me and (p_since is null or searched_at >= p_since);
  end if;
end;
$$;
comment on function public.forget_history(text, timestamptz) is
  'Forgets the signed-in person''s reading, searches or both, since a moment or all of it.';

create function public.forget_history_entry(p_what text, p_id uuid) returns void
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
end;
$$;
comment on function public.forget_history_entry(text, uuid) is
  'Forgets one of the signed-in person''s visits or searches.';

revoke execute on function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text),
  public.record_search(uuid, text, text, timestamptz, text, text),
  public.forget_history(text, timestamptz), public.forget_history_entry(text, uuid)
  from public, anon;
grant execute on function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text),
  public.record_search(uuid, text, text, timestamptz, text, text),
  public.forget_history(text, timestamptz), public.forget_history_entry(text, uuid)
  to authenticated;
