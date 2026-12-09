-- A gathering can meet online, every day, and by the sun. Three things a community asked for at
-- once (a dawn remembrance an hour before sunrise, a nightly study, an evening remembrance half
-- an hour before sunset, all in one meeting room), each of which any community may use alone:
--
--   - `url`: where it meets online, a link to join. With a place too, it meets in both.
--   - `repeat` takes `daily`.
--   - `sun` and `sun_offset`: its start counted from sunrise or sunset at the community's place,
--     so many minutes before (below zero) or after. The readers work the time out for each day.
--
-- Everything is a new column or a new value (docs/Features/communities.md, Staying compatible).
-- A shipped app build reads `weekday` and `starts_at` as required and falls back to weekly on a
-- repeat it does not know, so a daily gathering keeps a weekday and a start by the sun keeps a
-- clock time in `starts_at`: the time it came to on the day it was saved, which the save's
-- caller works out. An older build shows such a gathering weekly at that time, the nearest it
-- can say.

alter table public.community_meetups
  drop constraint community_meetups_repeat_check,
  add constraint community_meetups_repeat_check check (repeat in ('once', 'daily', 'weekly', 'fortnightly', 'monthly')),
  add column url text check (url is null or (length(url) <= 300 and url ~ '^https://[^[:space:]"<>]+$')),
  add column sun text check (sun is null or sun in ('sunrise', 'sunset')),
  add column sun_offset smallint check (sun_offset is null or sun_offset between -360 and 360),
  add constraint community_meetups_sun_shape check ((sun is null) = (sun_offset is null) and (sun is null or ends_at is null));
comment on column public.community_meetups.repeat is 'once (on on_date), daily, weekly (on weekday), fortnightly (every other week from from_date) or monthly (the nth weekday of each month).';
comment on column public.community_meetups.url is 'Where it meets online: the link to join, https. Null for a gathering in person alone.';
comment on column public.community_meetups.sun is 'The event of the sun its start is counted from, sunrise or sunset at the community''s place; null for a start on the clock.';
comment on column public.community_meetups.sun_offset is 'Minutes from that event to its start: below zero before it, above after, 0 at it. Null without one.';
comment on column public.community_meetups.starts_at is 'Its start on the community''s clock. For a start by the sun, the time that came to on the day it was saved, for a reader that does not know the sun''s columns.';

-- The save takes the link and the sun's two columns, lets a daily gathering be no Friday prayer
-- by its name alone, and clears the end of a start by the sun.
create or replace function public.save_meetup(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['location_id', 'weekday', 'starts_at', 'ends_at', 'notes', 'kind', 'on_date', 'name', 'tags', 'repeat', 'nth', 'from_date', 'url', 'sun', 'sun_offset'];
  k text;
  out_id uuid := p_id;
  v_date date;
  v_day smallint;
  v_kind text;
  v_name text;
  v_repeat text;
  v_nth smallint;
  v_from date;
  v_tags text[];
  v_sun text;
  v_offset smallint;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  if not public.can_keep_community(p_community) then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if p_patch ? 'location_id' and nullif(p_patch->>'location_id', '') is not null and not exists (
    select 1 from public.community_locations cl
    where cl.community_id = p_community and cl.location_id = (p_patch->>'location_id')::uuid
  ) then
    raise exception 'the location is not the community''s';
  end if;
  if p_patch ? 'tags' and jsonb_typeof(p_patch->'tags') <> 'array' then raise exception 'the tags are a list'; end if;
  if out_id is null then
    insert into public.community_meetups (community_id) values (p_community) returning id into out_id;
  end if;
  select m.on_date, m.weekday, m.kind, m.name, m.repeat, m.nth, m.from_date, m.tags, m.sun, m.sun_offset
    into v_date, v_day, v_kind, v_name, v_repeat, v_nth, v_from, v_tags, v_sun, v_offset
    from public.community_meetups m where m.id = out_id and m.community_id = p_community;
  if not found then raise exception 'no such meetup'; end if;
  if p_patch ? 'on_date' then v_date := nullif(p_patch->>'on_date', '')::date; end if;
  if p_patch ? 'weekday' then v_day := (p_patch->>'weekday')::smallint; end if;
  if p_patch ? 'kind' then v_kind := p_patch->>'kind'; end if;
  if p_patch ? 'name' then v_name := left(regexp_replace(btrim(coalesce(p_patch->>'name', '')), '\s+', ' ', 'g'), 60); end if;
  if p_patch ? 'nth' then v_nth := nullif(p_patch->>'nth', '')::smallint; end if;
  if p_patch ? 'from_date' then v_from := nullif(p_patch->>'from_date', '')::date; end if;
  if p_patch ? 'sun' then v_sun := nullif(p_patch->>'sun', ''); end if;
  if p_patch ? 'sun_offset' then v_offset := nullif(p_patch->>'sun_offset', '')::smallint; end if;
  -- The minutes belong to the sun's event: none without one, and at the event itself where unsaid.
  if v_sun is null then v_offset := null; elsif v_offset is null then v_offset := 0; end if;
  if p_patch ? 'tags' then
    -- Each trimmed, its runs of space made one, blanks and repeats dropped, in the order given.
    select coalesce(array_agg(t order by o), '{}') into v_tags from (
      select distinct on (lower(t)) t, o from (
        select left(regexp_replace(btrim(x), '\s+', ' ', 'g'), 30) t, o
        from jsonb_array_elements_text(p_patch->'tags') with ordinality e(x, o)
      ) s where t <> '' order by lower(t), o
    ) d;
  end if;
  if p_patch ? 'repeat' then
    v_repeat := p_patch->>'repeat';
  elsif p_patch ? 'on_date' then
    -- An older client sets a date or clears it, with no repeat: once, or back to weekly.
    v_repeat := case when v_date is null then 'weekly' else 'once' end;
  end if;
  -- What the repeat does not use is let go, so a change of repeat leaves nothing stale behind.
  if v_repeat <> 'once' then v_date := null; end if;
  if v_repeat <> 'monthly' then v_nth := null; end if;
  -- The day follows the date that pins it.
  if v_repeat = 'once' and v_date is not null then v_day := extract(dow from v_date)::smallint; end if;
  if v_from is not null and v_repeat <> 'once' then v_day := extract(dow from v_from)::smallint; end if;
  if v_repeat = 'once' then v_from := null; end if;
  if v_name <> '' then
    v_kind := case
      when v_day = 5 and v_repeat not in ('once', 'daily') and v_name ~* '(friday|\mjum)' then 'friday_prayer'
      when v_repeat = 'once' then 'event'
      else 'gathering'
    end;
  end if;
  if v_kind = 'friday_prayer' and v_day <> 5 then raise exception 'the Friday prayer is on a Friday'; end if;
  update public.community_meetups m set
    location_id = case when p_patch ? 'location_id' then nullif(p_patch->>'location_id', '')::uuid else m.location_id end,
    weekday = v_day,
    on_date = v_date,
    kind = v_kind,
    name = v_name,
    tags = v_tags,
    repeat = v_repeat,
    nth = v_nth,
    from_date = v_from,
    sun = v_sun,
    sun_offset = v_offset,
    url = case when p_patch ? 'url' then nullif(btrim(coalesce(p_patch->>'url', '')), '') else m.url end,
    starts_at = case when p_patch ? 'starts_at' then (p_patch->>'starts_at')::time else m.starts_at end,
    -- A start by the sun has no end on the clock, whatever an older client sends with it.
    ends_at = case
      when v_sun is not null then null
      when p_patch ? 'ends_at' then nullif(p_patch->>'ends_at', '')::time
      else m.ends_at
    end,
    notes = case when p_patch ? 'notes' then left(btrim(coalesce(p_patch->>'notes', '')), 500) else m.notes end
  where m.id = out_id;
  return out_id;
end;
$$;
