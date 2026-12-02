-- A vicinity is managed as a record of its own, as a contact or an address is: it keeps its own
-- picture, which its tile takes (else the first of its communities' pictures, as before), and its
-- name may be corrected where it stands rather than only by setting another. It is still made
-- from a community's sheet by the name typed there, and still goes with the last community to
-- leave it; nothing makes one in advance.

alter table public.community_vicinities add column image_url text not null default ''
  check (image_url = '' or (image_url ~ '^https://.' and length(image_url) <= 2048));
comment on column public.community_vicinities.image_url is 'The picture the vicinity''s tile takes, or none, when the tile takes the first of its communities'' pictures.';

-- Whoever keeps every community a vicinity holds keeps the vicinity: its name and picture speak
-- for all of them. A developer keeps them all.
create function public.can_keep_vicinity(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.communities c where c.vicinity = p_id)
    and not exists (
      select 1 from public.communities c
      where c.vicinity = p_id and not public.can_keep_community(c.id)
    );
$$;
revoke execute on function public.can_keep_vicinity(text) from public, anon, authenticated;

-- A vicinity's name and picture, by their keys (`title`, `image_url`); a key left out stays. A
-- name another vicinity has is refused, since a community joins a vicinity by its name.
create function public.save_vicinity(p_id text, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_title text;
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'the patch is an object';
  end if;
  if exists (select 1 from jsonb_object_keys(p_patch) k where k not in ('title', 'image_url')) then
    raise exception 'no such field';
  end if;
  if not exists (select 1 from public.community_vicinities v where v.id = p_id) then
    raise exception 'no such vicinity';
  end if;
  if not public.can_keep_vicinity(p_id) then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_patch ? 'title' then
    v_title := btrim(coalesce(p_patch->>'title', ''));
    if length(v_title) not between 1 and 60 then
      raise exception 'a name of 1 to 60 characters' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.community_vicinities v where v.id <> p_id and lower(v.title) = lower(v_title)
    ) then
      raise exception 'a vicinity has that name' using errcode = '23505';
    end if;
  end if;
  update public.community_vicinities v set
    title = case when p_patch ? 'title' then v_title else v.title end,
    image_url = case when p_patch ? 'image_url' then btrim(coalesce(p_patch->>'image_url', '')) else v.image_url end
  where v.id = p_id;
end;
$$;
comment on function public.save_vicinity(text, jsonb) is 'A vicinity''s name or picture, by whoever keeps every community it holds; a name another vicinity has is refused.';
revoke all on function public.save_vicinity(text, jsonb) from public, anon;
grant execute on function public.save_vicinity(text, jsonb) to authenticated;
