-- The areas of the world a community is listed under, and the kinds of gathering a community
-- holds, as rows rather than a check constraint, a code list on the site and a static list in
-- the app, so that regrouping the world or naming a new kind is a content edit that every client
-- follows at its next read. A community keeps any number of meetups (the one-per-community index
-- goes): Los Angeles gathers at noon and again at one, each row with its own place, so the two can
-- part later. A meetup is of a kind and may carry a date, for a one-off event; an undated one
-- repeats weekly on its weekday, which a dated one takes from its date. A shipped app build reads
-- these tables by column: nothing here renames, removes or loosens a column it selects
-- (docs/Features/communities.md, Staying compatible).

-- The areas: an id as the site's addresses carry it, a title, the order the page lists them in,
-- and the countries that fall in it, by ISO 3166 alpha-2 code as Google gives them. The rows are
-- content (logged, synced, loaded by pnpm db prod:run), so this makes the table alone.
create table public.community_areas (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{0,31}$'),
  title text not null check (length(btrim(title)) between 1 and 60),
  position integer not null default 0,
  countries text[] not null default '{}'
);
comment on table public.community_areas is 'The areas of the world a community is listed under, in position order, each with the countries that fall in it (ISO 3166 alpha-2). Content: edited in production, read by the site and the app.';
alter table public.community_areas enable row level security;
create policy "Everyone reads the areas" on public.community_areas for select to anon, authenticated using (true);
grant select on public.community_areas to anon, authenticated, drift_reader;
grant all on public.community_areas to service_role;
create trigger community_areas_record_changes after insert or delete or update on public.community_areas
  for each row execute function public.record_content_change();
create trigger community_areas_refuse_truncate before truncate on public.community_areas
  for each statement execute function public.refuse_content_truncate();

-- An area in use stays: its communities and its grants name it.
create function public.community_area_kept() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.communities c where c.area = old.id) then
    raise exception 'the area % still holds communities', old.id;
  end if;
  if exists (select 1 from public.contribution_grants g where g.concern = 'communities' and g.scope = old.id) then
    raise exception 'the area % is still granted', old.id;
  end if;
  return old;
end;
$$;
revoke all on function public.community_area_kept() from public, anon, authenticated;
create trigger community_areas_kept before delete on public.community_areas
  for each row execute function public.community_area_kept();

-- A community's area is one of the rows, or none (''); the check that listed them goes.
alter table public.communities drop constraint communities_area_check;
create function public.community_area_known() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.area <> '' and not exists (select 1 from public.community_areas a where a.id = new.area) then
    raise exception 'no such area: %', new.area;
  end if;
  return new;
end;
$$;
revoke all on function public.community_area_known() from public, anon, authenticated;
create trigger communities_area_known before insert or update of area on public.communities
  for each row execute function public.community_area_known();

-- A grant's or a request's area is one of the rows too.
create or replace function public.contribution_scope_ok(p_concern text, p_scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_scope, '') = '' or case p_concern
    when 'communities' then exists (select 1 from public.community_areas a where a.id = p_scope)
    when 'quran-translations' then exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'quran_verses' and c.column_name = p_scope
        and c.data_type = 'text' and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
    )
    else false
  end;
$$;

-- The kinds of gathering: the Friday prayer, a gathering on another day, an event. Rows as the
-- areas are, so a kind is added in production and the site and the app name it from here.
create table public.community_meetup_kinds (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{0,31}$'),
  title text not null check (length(btrim(title)) between 1 and 40),
  position integer not null default 0
);
comment on table public.community_meetup_kinds is 'The kinds of gathering a community holds (friday_prayer, gathering, event), in position order, each named as the pages say it. Content.';
alter table public.community_meetup_kinds enable row level security;
create policy "Everyone reads the kinds" on public.community_meetup_kinds for select to anon, authenticated using (true);
grant select on public.community_meetup_kinds to anon, authenticated, drift_reader;
grant all on public.community_meetup_kinds to service_role;
create trigger community_meetup_kinds_record_changes after insert or delete or update on public.community_meetup_kinds
  for each row execute function public.record_content_change();
create trigger community_meetup_kinds_refuse_truncate before truncate on public.community_meetup_kinds
  for each statement execute function public.refuse_content_truncate();

create function public.community_meetup_kind_kept() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.community_meetups m where m.kind = old.id) then
    raise exception 'the kind % still has meetups', old.id;
  end if;
  return old;
end;
$$;
revoke all on function public.community_meetup_kind_kept() from public, anon, authenticated;
create trigger community_meetup_kinds_kept before delete on public.community_meetup_kinds
  for each row execute function public.community_meetup_kind_kept();

-- A meetup is of a kind, and a dated one is a one-off on that day: its weekday is the date's.
-- Both columns are new and the old ones keep their meaning, so an app build reading the old
-- shape still reads every row.
alter table public.community_meetups
  add column kind text not null default 'friday_prayer',
  add column on_date date,
  add constraint community_meetups_date_day check (on_date is null or extract(dow from on_date)::smallint = weekday);
comment on column public.community_meetups.kind is 'What the gathering is (community_meetup_kinds): friday_prayer, gathering, event.';
comment on column public.community_meetups.on_date is 'The one day a one-off gathering falls on; null for one that repeats weekly on its weekday.';

create function public.community_meetup_kind_known() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.community_meetup_kinds k where k.id = new.kind) then
    raise exception 'no such kind: %', new.kind;
  end if;
  return new;
end;
$$;
revoke all on function public.community_meetup_kind_known() from public, anon, authenticated;
create trigger community_meetups_kind_known before insert or update of kind on public.community_meetups
  for each row execute function public.community_meetup_kind_known();

-- Any number of meetups a community, in the order they fall.
drop index public.community_meetups_one_per_community;
create index community_meetups_community on public.community_meetups (community_id, weekday, starts_at);

-- The save takes the kind and the date; a dated meetup's weekday is the date's, and the Friday
-- prayer is on a Friday.
create or replace function public.save_meetup(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['location_id', 'weekday', 'starts_at', 'ends_at', 'notes', 'kind', 'on_date'];
  k text;
  out_id uuid := p_id;
  v_date date;
  v_day smallint;
  v_kind text;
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
  if out_id is null then
    insert into public.community_meetups (community_id) values (p_community) returning id into out_id;
  end if;
  select m.on_date, m.weekday, m.kind into v_date, v_day, v_kind
    from public.community_meetups m where m.id = out_id and m.community_id = p_community;
  if not found then raise exception 'no such meetup'; end if;
  if p_patch ? 'on_date' then v_date := nullif(p_patch->>'on_date', '')::date; end if;
  if p_patch ? 'weekday' then v_day := (p_patch->>'weekday')::smallint; end if;
  if p_patch ? 'kind' then v_kind := p_patch->>'kind'; end if;
  -- A dated gathering falls on its date's day, whatever the day given.
  if v_date is not null then v_day := extract(dow from v_date)::smallint; end if;
  if v_kind = 'friday_prayer' and v_day <> 5 then raise exception 'the Friday prayer is on a Friday'; end if;
  update public.community_meetups m set
    location_id = case when p_patch ? 'location_id' then nullif(p_patch->>'location_id', '')::uuid else m.location_id end,
    weekday = v_day,
    on_date = v_date,
    kind = v_kind,
    starts_at = case when p_patch ? 'starts_at' then (p_patch->>'starts_at')::time else m.starts_at end,
    ends_at = case when p_patch ? 'ends_at' then nullif(p_patch->>'ends_at', '')::time else m.ends_at end,
    notes = case when p_patch ? 'notes' then left(btrim(coalesce(p_patch->>'notes', '')), 500) else m.notes end
  where m.id = out_id;
  return out_id;
end;
$$;
