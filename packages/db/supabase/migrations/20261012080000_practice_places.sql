-- A person's city for their practices, kept with their account: its name, where it is and its
-- clock, serving the prayer times and the month of fasting alike. The calculation is fixed, so the
-- afternoon method went, and a row only its owner writes needs no revision check: the last city
-- chosen is the city. The settings table is renamed in place, keeping the cities already saved.
drop function public.save_practice_settings(text, double precision, double precision, text, text, bigint);
drop function public.remove_practice_settings(bigint);

alter table public.practice_settings rename to practice_places;
alter table public.practice_places rename column location_label to label;
alter table public.practice_places drop column afternoon_method, drop column revision;
alter table public.practice_places rename constraint practice_settings_pkey to practice_places_pkey;
alter table public.practice_places rename constraint practice_settings_user_id_fkey to practice_places_user_id_fkey;
alter table public.practice_places rename constraint practice_settings_location_label_check to practice_places_label_check;
alter table public.practice_places rename constraint practice_settings_latitude_check to practice_places_latitude_check;
alter table public.practice_places rename constraint practice_settings_longitude_check to practice_places_longitude_check;
alter table public.practice_places rename constraint practice_settings_time_zone_check to practice_places_time_zone_check;
alter policy "Members read their own practice settings" on public.practice_places
  rename to "Members read their own city";

comment on table public.practice_places is 'The city a person chose for their practices, one per account. Private runtime data: only its owner reads or writes it.';
comment on column public.practice_places.label is 'The city as it was chosen, as "Tucson, AZ, USA".';
comment on column public.practice_places.time_zone is 'The city''s IANA time zone, which the times are read in.';

create function public.set_practice_place(
  label text, latitude double precision, longitude double precision, time_zone text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'no such account' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = set_practice_place.time_zone) then
    raise exception 'no such time zone' using errcode = '22023';
  end if;
  insert into public.practice_places (user_id, label, latitude, longitude, time_zone)
    values (auth.uid(), btrim(set_practice_place.label), set_practice_place.latitude,
      set_practice_place.longitude, set_practice_place.time_zone)
    on conflict (user_id) do update set
      label = excluded.label, latitude = excluded.latitude, longitude = excluded.longitude,
      time_zone = excluded.time_zone, updated_at = now();
end;
$$;
comment on function public.set_practice_place(text, double precision, double precision, text) is 'Keeps the signed-in person''s city for their practices, replacing the one before.';

create function public.remove_practice_place() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'no such account' using errcode = '42501';
  end if;
  delete from public.practice_places where user_id = auth.uid();
end;
$$;
comment on function public.remove_practice_place() is 'Forgets the signed-in person''s city.';

revoke all on function public.set_practice_place(text, double precision, double precision, text) from public, anon;
revoke all on function public.remove_practice_place() from public, anon;
grant execute on function public.set_practice_place(text, double precision, double precision, text) to authenticated, service_role;
grant execute on function public.remove_practice_place() to authenticated, service_role;
