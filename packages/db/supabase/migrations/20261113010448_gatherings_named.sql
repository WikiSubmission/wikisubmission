-- A gathering is named by its community rather than typed from a list, since what a gathering is
-- differs from one place to the next; it carries notes as tags ("Recitations", "Open to all",
-- "Farsi friendly") for a reader to take in at a glance; and its time is a single date or a
-- repeat: weekly, every other week, or monthly on the nth weekday (the first Saturday, the last
-- Sunday). A location gains the ways to reach it, as a contact has them: a website, an email, a
-- phone and an Instagram.
--
-- Everything is a new column (docs/Features/communities.md, Staying compatible). A shipped app
-- build reads `kind`, `weekday`, `starts_at`, `ends_at`, `on_date` and `notes`, so those keep
-- their meaning: `kind` is now worked out from the name and the repeat, `weekday` is the repeat's
-- day, and `on_date` stays the one day of a single gathering. An older build shows an every-other-
-- week or monthly gathering as a weekly one on its day, the nearest it can say.

alter table public.community_meetups
  add column name text not null default '' check (length(name) <= 60 and name !~ '[[:cntrl:]]'),
  add column tags text[] not null default '{}',
  add column repeat text not null default 'weekly' check (repeat in ('once', 'weekly', 'fortnightly', 'monthly')),
  add column nth smallint check (nth is null or nth in (1, 2, 3, 4, -1)),
  add column from_date date;
comment on column public.community_meetups.name is 'What the community calls it: Friday prayer, Study circle, Eid dinner. Empty on a row from before names, which the kind names.';
comment on column public.community_meetups.tags is 'Notes as tags a reader takes in at a glance: Recitations, Open to all, Farsi friendly. At most 8, each 1 to 30 characters.';
comment on column public.community_meetups.repeat is 'once (on on_date), weekly (on weekday), fortnightly (every other week from from_date) or monthly (the nth weekday of each month).';
comment on column public.community_meetups.nth is 'For a monthly gathering, which of the month''s weekdays: 1 to 4, or -1 for the last.';
comment on column public.community_meetups.from_date is 'When a repeat begins: the first of an every-other-week gathering, whose weekday it gives; optional for the others.';

-- The rows from before were named by their kind and marked once or weekly in production as this
-- applied there; content is never written here, so a replay from zero takes them from production's.

-- Tags are short words, each once, at most eight; a check on the array rather than a table, since
-- they belong to the gathering and are read with it.
create function public.meetup_tags_ok(p_tags text[]) returns boolean
language sql immutable set search_path = '' as $$
  select cardinality(p_tags) <= 8
    and not exists (select 1 from unnest(p_tags) t where length(btrim(t)) not between 1 and 30 or t <> btrim(t) or t ~ '[[:cntrl:],]')
    and cardinality(p_tags) = (select count(distinct lower(t)) from unnest(p_tags) t)
$$;
revoke all on function public.meetup_tags_ok(text[]) from public, anon, authenticated;
alter table public.community_meetups
  add constraint community_meetups_tags_ok check (public.meetup_tags_ok(tags)),
  add constraint community_meetups_repeat_shape check (
    case repeat
      when 'once' then on_date is not null
      when 'monthly' then on_date is null and nth is not null
      when 'fortnightly' then on_date is null and from_date is not null
      else on_date is null
    end
  ),
  add constraint community_meetups_from_day check (from_date is null or extract(dow from from_date)::smallint = weekday);

-- The ways to reach a place, held to the shapes a contact's are.
alter table public.locations
  add column website text check (website is null or (length(website) <= 300 and website ~ '^https?://[^[:space:]"<>]+$')),
  add column email text check (email is null or (length(email) <= 120 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@.]+$')),
  add column phone text check (phone is null or (length(phone) <= 32 and phone ~ '^\+[0-9][0-9 ()-]{5,30}[0-9]$')),
  add column instagram text check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');
comment on column public.locations.website is 'The place''s own site, https.';
comment on column public.locations.email is 'An address that reaches the place.';
comment on column public.locations.phone is 'A number that reaches the place, international form (+1 310 ...).';
comment on column public.locations.instagram is 'The place''s Instagram handle, without the @.';

create or replace function public.save_location(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['name', 'address', 'latitude', 'longitude', 'place_id', 'notes', 'website', 'email', 'phone', 'instagram'];
  k text;
  out_id uuid := p_id;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  if out_id is null then
    if p_community is null then raise exception 'a new location is a community''s'; end if;
    insert into public.locations (name) values (left(btrim(coalesce(p_patch->>'name', '')), 120))
      returning id into out_id;
    insert into public.community_locations (community_id, location_id) values (p_community, out_id);
  end if;
  update public.locations l set
    name = case when p_patch ? 'name' then left(btrim(p_patch->>'name'), 120) else l.name end,
    address = case when p_patch ? 'address' then left(btrim(coalesce(p_patch->>'address', '')), 200) else l.address end,
    latitude = case when p_patch ? 'latitude' then (p_patch->>'latitude')::double precision else l.latitude end,
    longitude = case when p_patch ? 'longitude' then (p_patch->>'longitude')::double precision else l.longitude end,
    place_id = case when p_patch ? 'place_id' then left(coalesce(p_patch->>'place_id', ''), 200) else l.place_id end,
    notes = case when p_patch ? 'notes' then left(btrim(coalesce(p_patch->>'notes', '')), 500) else l.notes end,
    website = case when p_patch ? 'website' then nullif(btrim(coalesce(p_patch->>'website', '')), '') else l.website end,
    email = case when p_patch ? 'email' then nullif(btrim(coalesce(p_patch->>'email', '')), '') else l.email end,
    phone = case when p_patch ? 'phone' then nullif(btrim(coalesce(p_patch->>'phone', '')), '') else l.phone end,
    instagram = case when p_patch ? 'instagram' then nullif(ltrim(btrim(coalesce(p_patch->>'instagram', '')), '@'), '') else l.instagram end
  where l.id = out_id;
  if not found then raise exception 'no such location'; end if;
  return out_id;
end;
$$;

-- The save takes the name, the tags and the repeat. The day follows the date that pins it (a
-- single gathering's, or the first of an every-other-week one); the kind an older build names it
-- by is worked out: the Friday prayer where the name says so and it falls on a Friday, an event
-- for a single date, a gathering otherwise. A row with no name keeps the kind it was given.
create or replace function public.save_meetup(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['location_id', 'weekday', 'starts_at', 'ends_at', 'notes', 'kind', 'on_date', 'name', 'tags', 'repeat', 'nth', 'from_date'];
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
  select m.on_date, m.weekday, m.kind, m.name, m.repeat, m.nth, m.from_date, m.tags
    into v_date, v_day, v_kind, v_name, v_repeat, v_nth, v_from, v_tags
    from public.community_meetups m where m.id = out_id and m.community_id = p_community;
  if not found then raise exception 'no such meetup'; end if;
  if p_patch ? 'on_date' then v_date := nullif(p_patch->>'on_date', '')::date; end if;
  if p_patch ? 'weekday' then v_day := (p_patch->>'weekday')::smallint; end if;
  if p_patch ? 'kind' then v_kind := p_patch->>'kind'; end if;
  if p_patch ? 'name' then v_name := left(regexp_replace(btrim(coalesce(p_patch->>'name', '')), '\s+', ' ', 'g'), 60); end if;
  if p_patch ? 'nth' then v_nth := nullif(p_patch->>'nth', '')::smallint; end if;
  if p_patch ? 'from_date' then v_from := nullif(p_patch->>'from_date', '')::date; end if;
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
      when v_day = 5 and v_repeat <> 'once' and v_name ~* '(friday|\mjum)' then 'friday_prayer'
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
    starts_at = case when p_patch ? 'starts_at' then (p_patch->>'starts_at')::time else m.starts_at end,
    ends_at = case when p_patch ? 'ends_at' then nullif(p_patch->>'ends_at', '')::time else m.ends_at end,
    notes = case when p_patch ? 'notes' then left(btrim(coalesce(p_patch->>'notes', '')), 500) else m.notes end
  where m.id = out_id;
  return out_id;
end;
$$;
