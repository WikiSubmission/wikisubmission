-- The Quran's book editions, one row a built PDF: a language alone, or languages with the
-- Arabic, named by the key the reader asks for ("english", "english+arabic"). The Library lists a
-- language's edition as a work; this table is how the reader finds the edition its own choices
-- describe, including the ones the Library does not list. Rows are written by the build
-- (pnpm db quran:pdf), never by hand, so the change log does not watch them.

create table public.quran_editions (
  key text primary key check (key ~ '^[a-z]+(\+[a-z]+)*$'),
  storage_path text not null,
  file_hash text not null,
  size_bytes bigint not null check (size_bytes > 0),
  built_from text not null
);

comment on table public.quran_editions is
  'The Quran''s PDF editions by key: where the built file is kept, its hash and size, and the hash of the text and template it was built from.';

alter table public.quran_editions enable row level security;

create policy "Anyone reads the Quran's editions" on public.quran_editions
  for select using (true);

grant select on table public.quran_editions to anon, authenticated;
grant all on table public.quran_editions to service_role;

-- An edition's file is kept beside the Library's, which a reader downloads only when a visible
-- work names it. An edition with the Arabic is no work's, so its own row opens it.
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Storage is not running here; the editions'' read policy is left out.';
    return;
  end if;
  drop policy if exists "Readers download the Quran's editions" on storage.objects;
  create policy "Readers download the Quran's editions" on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'library' and exists (
      select 1 from public.quran_editions e where e.storage_path = objects.name));
end
$$;
