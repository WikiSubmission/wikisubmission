-- Unlisted means one thing in every section: left off every list, and opened by its link. A request
-- names what its link names in the x-ws-link header, and only then does that one item appear, so a
-- list, a search and a shipped app read exactly what they read before. What has never been live was
-- never linked to, and stays with the team.

create function public.link_opens(variadic p_names text[]) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-ws-link', '')
    = any(p_names);
$$;

alter table public.studio_assets add column was_live boolean not null default false;
alter table public.music_tracks add column was_live boolean not null default false;
alter table public.library_works add column was_live boolean not null default false;

-- Each sees the row as it was, so what is live today is remembered the moment it is taken down.
create function public.studio_was_live() returns trigger language plpgsql set search_path = '' as $$
begin
  new.was_live := new.was_live or new.state = 'review' or (tg_op = 'UPDATE' and old.state = 'review');
  return new;
end $$;
create function public.music_was_live() returns trigger language plpgsql set search_path = '' as $$
begin
  new.was_live := new.was_live or new.published or (tg_op = 'UPDATE' and old.published);
  return new;
end $$;
create function public.library_was_live() returns trigger language plpgsql set search_path = '' as $$
begin
  new.was_live := new.was_live or (new.status = 'published' and new.access = 'public')
    or (tg_op = 'UPDATE' and old.status = 'published' and old.access = 'public');
  return new;
end $$;
revoke all on function public.link_opens(text[]) from public;
grant execute on function public.link_opens(text[]) to anon, authenticated, service_role;
revoke all on function public.studio_was_live(), public.music_was_live(), public.library_was_live()
  from public, anon, authenticated;

create trigger studio_assets_was_live before insert or update on public.studio_assets
  for each row execute function public.studio_was_live();
create trigger music_tracks_was_live before insert or update on public.music_tracks
  for each row execute function public.music_was_live();
create trigger library_works_was_live before insert or update on public.library_works
  for each row execute function public.library_was_live();

-- Studio. A collection's link opens its files only while none of them is live: an unlisted file in a
-- live collection is opened by its own link.
grant select (was_live) on public.studio_assets to anon;
create function public.studio_album_linked(p_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.studio_albums al
    where al.id = p_album and public.link_opens(al.id::text, al.code)
      and not exists (select from public.studio_assets a where a.album = al.id and a.state = 'review'));
$$;
revoke all on function public.studio_album_linked(uuid) from public, anon, authenticated;
grant execute on function public.studio_album_linked(uuid) to anon;
create policy "Guests open unlisted Studio files by link" on public.studio_assets for select to anon
  using (state = 'draft' and was_live
    and (public.link_opens(id::text, code) or public.studio_album_linked(album)));
create policy "Guests open unlisted Studio albums by link" on public.studio_albums for select to anon
  using (exists (select from public.studio_assets a where a.album = studio_albums.id
    and (public.link_opens(a.id::text, a.code) or public.link_opens(studio_albums.id::text, studio_albums.code))));
do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  -- The assets' own rules decide which of them this finds.
  create policy "Guests read linked Studio files" on storage.objects for select to anon
    using (bucket_id = 'studio' and exists (
      select from public.studio_assets a where a.id::text = split_part(name, '/', 1)
        and a.state = 'draft'));
end $$;

-- Music.
grant select (was_live) on public.music_tracks to anon, authenticated;
create policy "Unlisted tracks open by link" on public.music_tracks for select to anon, authenticated
  using (not published and was_live
    and public.link_opens(variadic array[id::text, slug] || former_slugs));
create policy "Credits of a linked track open with it" on public.music_track_artists
  for select to anon, authenticated using (exists (select from public.music_tracks t
    where t.id = track_id and t.was_live
      and public.link_opens(variadic array[t.id::text, t.slug] || t.former_slugs)));

-- Library. Its parts, files and credits already follow library_work_visible.
grant select (was_live) on public.library_works to anon, authenticated;
create policy "Readers open unlisted works by link" on public.library_works
  for select to anon, authenticated
  using (status = 'unlisted' and access = 'public' and was_live
    and public.link_opens(id::text, slug));
create or replace function public.library_work_visible(p_work uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.library_works w where w.id = p_work and w.access = 'public'
    and (w.status = 'published' or (w.was_live and public.link_opens(w.id::text, w.slug))));
$$;
