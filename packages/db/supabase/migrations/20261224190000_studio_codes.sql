-- A short public code for each Studio file and collection, which their pages are addressed by.
-- Eight characters with none that read as another (no 0, 1, i, l or o). An id's first characters
-- are its time, so a shortened id would not tell two uploads apart.
create function public.studio_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789abcdefghjkmnpqrstuvwxyz', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 8)
$$;
revoke all on function public.studio_code() from public, anon, authenticated;
grant execute on function public.studio_code() to service_role;

alter table public.studio_assets add column code text not null default public.studio_code()
  constraint studio_assets_code_shape check (code ~ '^[2-9a-hjkmnp-z]{8}$')
  constraint studio_assets_code unique;
alter table public.studio_albums add column code text not null default public.studio_code()
  constraint studio_albums_code_shape check (code ~ '^[2-9a-hjkmnp-z]{8}$')
  constraint studio_albums_code unique;

grant select (code) on public.studio_assets to anon;
grant select (code) on public.studio_albums to anon;
