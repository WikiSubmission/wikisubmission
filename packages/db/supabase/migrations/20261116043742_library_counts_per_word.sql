-- The Library's counts find a work as its listings do: every word of the search somewhere in the
-- title or the credit, so "quran hadith and islam" counts "Quran, Hadith and Islam". The caller
-- sends the words already cleaned of pattern characters (`libraryWords`); the signature is kept.
create or replace function public.library_counts(p_query text default '')
returns table(shelf_id uuid, total bigint)
language sql stable
set search_path to ''
as $$
  select c.shelf_id, count(*) from public.library_catalog c
  where not exists (
    select 1 from unnest(regexp_split_to_array(btrim(coalesce(p_query, '')), '\s+')) w
    where w <> '' and not (c.title ilike '%' || w || '%' or coalesce(c.author, '') ilike '%' || w || '%')
  )
  group by c.shelf_id;
$$;
