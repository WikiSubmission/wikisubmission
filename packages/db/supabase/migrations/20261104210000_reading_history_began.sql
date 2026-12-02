-- Where a visit began, beside how far it reached, so a sura's visit says the verses read (2:12-40)
-- rather than the sura alone, which in 286 verses says little of where the reader was.
alter table public.reading_history add column began text check (char_length(began) <= 40);
comment on column public.reading_history.began is
  'Where the reader began, in the same terms as reached: a sura''s lowest verse seen, so its visit reads as the verses from began to reached.';

drop function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text);

/*
 * Keeps a visit, or grows the one kept under its id: its last moment, its active seconds and how
 * far it reached only ever grow, and it was listened to once it was. The client sends a visit's
 * totals each time, so a repeat or a late send changes nothing it should not. Times ahead of now
 * are taken as now; where it began only ever goes back, as how far it reached only goes on.
 * False, and nothing kept, while history is paused. An account keeps its latest
 * 5,000 visits; older ones go as new ones come.
 */
create function public.record_reading(
  p_id uuid, p_kind text, p_ref text, p_started_at timestamptz, p_last_at timestamptz,
  p_seconds integer, p_progress real default null, p_reached text default null,
  p_listened boolean default false, p_client text default 'web', p_began text default null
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
comment on function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text, text) is
  'Keeps or grows one of the signed-in person''s reading visits; false while their history is paused.';

revoke execute on function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text, text)
  from public, anon;
grant execute on function public.record_reading(uuid, text, text, timestamptz, timestamptz, integer, real, text, boolean, text, text)
  to authenticated;
