-- /communities/areas/<area> is an area's page, so no community may take the id areas, as none may
-- take online or sitemap, the addresses beside /communities/<id> that are no community's.
alter table public.communities drop constraint communities_id_check;
alter table public.communities add constraint communities_id_check
  check (id ~ '^[a-z][a-z0-9]{0,31}$' and id not in ('online', 'sitemap', 'areas'));
