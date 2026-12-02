-- Communities, held in the database where the app alone held them (the October 24 audit).

-- A new id is the name's whole slug up to 32 (communityId in packages/db), where it stopped at 12
-- (the Discord group became wikisubmissi). Ids already minted stand. The addresses beside
-- /communities/<id> that are no community's are reserved here as well as in the app.
alter table public.communities drop constraint communities_id_check;
alter table public.communities add constraint communities_id_check
  check (id ~ '^[a-z][a-z0-9]{0,31}$' and id not in ('online', 'sitemap'));
alter table public.online_communities drop constraint online_communities_id_check;
alter table public.online_communities add constraint online_communities_id_check
  check (id ~ '^[a-z][a-z0-9]{0,31}$');

-- An open group shows its link as the way in, so it is published only with a real one: a host
-- after the scheme, never the https:// a new group starts with. A group by invite is reached
-- through its people.
alter table public.online_communities add constraint online_communities_open_link
  check (not published or access <> 'public'
    or url ~* '^https?://[^/?#[:space:].]+(\.[^/?#[:space:].]+)+([/?#][^[:space:]]*)?$');

-- A gathering ends after it starts, or is left open.
alter table public.community_meetups add constraint community_meetups_ends_after_start
  check (ends_at is null or ends_at > starts_at);

-- Every area is one the app knows; the rows have held it since it was added.
alter table public.communities validate constraint communities_area_check;
