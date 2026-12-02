-- Personal settings are runtime data. Staff roles do not grant access to another person's place.
create table public.practice_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  location_label text not null check (
    length(btrim(location_label)) between 1 and 160 and location_label !~ '[[:cntrl:]]'
  ),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  time_zone text not null check (length(time_zone) between 1 and 100),
  afternoon_method text not null default 'shadow' check (afternoon_method in ('shadow', 'midpoint')),
  revision bigint generated always as identity check (revision > 0),
  updated_at timestamptz not null default now()
);
comment on table public.practice_settings is 'One saved default prayer location and calculation choice per account. Private runtime data.';
alter table public.practice_settings enable row level security;
create policy "Members read their own practice settings"
  on public.practice_settings for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.practice_settings to authenticated;
grant all on public.practice_settings to service_role;

create function public.save_practice_settings(
  p_location_label text, p_latitude double precision, p_longitude double precision,
  p_time_zone text, p_afternoon_method text, p_expected_revision bigint default 0
) returns public.practice_settings
language plpgsql security definer set search_path = '' as $$
declare
  saved public.practice_settings;
begin
  if auth.uid() is null then
    raise exception 'Sign in to save your location.' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'Choose a valid time zone.' using errcode = '22023';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Read the saved settings before changing them.' using errcode = '22023';
  end if;
  -- A create cannot overwrite an existing row. An update cannot recreate a removed row.
  if p_expected_revision = 0 then
    insert into public.practice_settings
      (user_id, location_label, latitude, longitude, time_zone, afternoon_method)
      values (auth.uid(), btrim(p_location_label), p_latitude, p_longitude, p_time_zone, p_afternoon_method)
      on conflict (user_id) do nothing
      returning * into saved;
  else
    update public.practice_settings set
      location_label = btrim(p_location_label), latitude = p_latitude,
      longitude = p_longitude, time_zone = p_time_zone,
      afternoon_method = p_afternoon_method, revision = default,
      updated_at = now()
    where user_id = auth.uid() and revision = p_expected_revision
    returning * into saved;
  end if;
  if saved.user_id is null then
    raise exception 'Your saved location changed. Reload it before saving.' using errcode = '40001';
  end if;
  return saved;
end;
$$;

create function public.remove_practice_settings(p_expected_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to remove your saved location.' using errcode = '42501';
  end if;
  delete from public.practice_settings
    where user_id = auth.uid() and revision = p_expected_revision;
  if not found then
    raise exception 'Your saved location changed. Reload it before removing it.' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.save_practice_settings(text, double precision, double precision, text, text, bigint) from public, anon, authenticated;
revoke all on function public.remove_practice_settings(bigint) from public, anon, authenticated;
grant execute on function public.save_practice_settings(text, double precision, double precision, text, text, bigint) to authenticated;
grant execute on function public.remove_practice_settings(bigint) to authenticated;
