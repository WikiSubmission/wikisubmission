-- History keeps far more: every look and every verse engaged with now counts, so 5,000 visits
-- could be a heavy reader's few months. An account keeps its latest 50,000 visits and 10,000
-- searches, trimmed only as a new one comes, by asking whether one stands past the cap rather than
-- counting them all on every save.
/*
 * Keeps a visit, or grows the one kept under its id: its last moment, its active seconds and how
 * far it reached only ever grow, and it was listened to once it was. The client sends a visit's
 * totals each time, so a repeat or a late send changes nothing it should not. Times ahead of now
 * are taken as now; where it began only ever goes back, as how far it reached only goes on.
 * False, and nothing kept, while history is paused. An account keeps its latest 50,000 visits;
 * the oldest goes as a new one comes past that.
 */
create or replace function public.record_reading(
  p_id uuid, p_kind text, p_ref text, p_started_at timestamptz, p_last_at timestamptz,
  p_seconds integer, p_progress real default null, p_reached text default null,
  p_listened boolean default false, p_client text default 'web', p_began text default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  fresh boolean;
  started constant timestamptz := least(coalesce(p_started_at, now()), now());
  last constant timestamptz := greatest(least(coalesce(p_last_at, now()), now()), started);
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if public.history_paused(me) then return false; end if;
  insert into public.reading_history as h
    (id, user_id, kind, ref, started_at, last_at, seconds, progress, reached, began, listened, client)
  values (p_id, me, p_kind, p_ref, started, last, least(greatest(coalesce(p_seconds, 0), 0), 86400),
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
create or replace function public.record_search(
  p_id uuid, p_query text, p_scope text default '', p_searched_at timestamptz default null,
  p_opened text default null, p_client text default 'web'
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  fresh boolean;
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if public.history_paused(me) then return false; end if;
  insert into public.search_history as s (id, user_id, query, scope, searched_at, opened, client)
  values (p_id, me, btrim(p_query), coalesce(p_scope, ''),
    least(coalesce(p_searched_at, now()), now()), nullif(p_opened, ''), coalesce(p_client, 'web'))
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
