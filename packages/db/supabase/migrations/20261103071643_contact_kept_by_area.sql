-- A contact or a location saved from its own page names no community, and the dashboard sends
-- that as an empty one, which `can_keep_community` read as the whole of the communities: a
-- contributor holding an area was refused the ways to reach a contact of that very area. An empty
-- community is now no community, so the areas the record serves decide.

create or replace function public.can_keep_contact(p_community text, p_contact uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (nullif(p_community, '') is null or public.can_keep_community(p_community))
    and (p_contact is null or not exists (
      select 1 from public.community_contacts cc join public.communities c on c.id = cc.community_id
      where cc.contact_id = p_contact and not public.can_contribute('communities', c.area)
    ))
    and (nullif(p_community, '') is not null or public.can_contribute('communities') or exists (
      select 1 from public.community_contacts cc where cc.contact_id = p_contact
    ));
$$;

create or replace function public.can_keep_location(p_community text, p_location uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (nullif(p_community, '') is null or public.can_keep_community(p_community))
    and (p_location is null or not exists (
      select 1 from public.community_locations cl join public.communities c on c.id = cl.community_id
      where cl.location_id = p_location and not public.can_contribute('communities', c.area)
    ))
    and (nullif(p_community, '') is not null or public.can_contribute('communities') or exists (
      select 1 from public.community_locations cl where cl.location_id = p_location
    ));
$$;
