-- A location Google placed no finer than an area, a city or a postal code, rather than a street
-- address or a venue: its address says where it is, not the door, so a page offers it as the
-- general area and says to ask for the exact address. Set as an address is resolved
-- (`resolved` in the dashboard's actions), from the kinds of place Google answers with.
alter table public.locations add column approximate boolean not null default false;

comment on column public.locations.approximate is
  'Placed no finer than an area (a city, a postal code): the address is the general area, not the door.';

-- The save takes it with the address it comes from.
create or replace function public.save_location(p_community text, p_patch jsonb, p_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  keys text[] := array['name', 'address', 'latitude', 'longitude', 'place_id', 'notes', 'website', 'email', 'phone', 'instagram', 'approximate'];
  k text;
  out_id uuid := p_id;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if not public.can_keep_location(p_community, p_id) then raise exception 'not yours to change' using errcode = '42501'; end if;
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
    instagram = case when p_patch ? 'instagram' then nullif(ltrim(btrim(coalesce(p_patch->>'instagram', '')), '@'), '') else l.instagram end,
    approximate = case when p_patch ? 'approximate' then coalesce((p_patch->>'approximate')::boolean, false) else l.approximate end
  where l.id = out_id;
  if not found then raise exception 'no such location'; end if;
  return out_id;
end;
$function$;
