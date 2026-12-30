-- A Studio code is six capitals and digits that begin with a letter, as a part number reads: M4X7QT.
-- It has no vowel, so no code is a word, and no 0 or 1. Six and not fewer, since an unlisted file is
-- opened by its code alone and must not be found by guessing.
create or replace function public.studio_code() returns text
language sql volatile set search_path = '' as $$
  select substr('BCDFGHJKLMNPQRSTVWXYZ', 1 + floor(random() * 21)::int, 1)
    || string_agg(substr('23456789BCDFGHJKLMNPQRSTVWXYZ', 1 + floor(random() * 29)::int, 1), '')
  from generate_series(1, 5)
$$;

-- The column is made again, which gives every row a code without editing content. The two rules that
-- read it are set down first and put back as they were.
drop policy "Guests open unlisted Studio files by link" on public.studio_assets;
drop policy "Guests open unlisted Studio albums by link" on public.studio_albums;

alter table public.studio_assets drop column code;
alter table public.studio_albums drop column code;
alter table public.studio_assets add column code text not null default public.studio_code()
  constraint studio_assets_code_shape check (code ~ '^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}$')
  constraint studio_assets_code unique;
alter table public.studio_albums add column code text not null default public.studio_code()
  constraint studio_albums_code_shape check (code ~ '^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}$')
  constraint studio_albums_code unique;
grant select (code) on public.studio_assets to anon;
grant select (code) on public.studio_albums to anon;

create policy "Guests open unlisted Studio files by link" on public.studio_assets for select to anon
  using (state = 'draft' and was_live
    and (public.link_opens(id::text, code) or public.studio_album_linked(album)));
create policy "Guests open unlisted Studio albums by link" on public.studio_albums for select to anon
  using (exists (select from public.studio_assets a where a.album = studio_albums.id
    and (public.link_opens(a.id::text, a.code) or public.link_opens(studio_albums.id::text, studio_albums.code))));
