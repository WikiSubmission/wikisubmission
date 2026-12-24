-- An edition of the Quran as a book, recorded by the person who built it on the dashboard rather
-- than by production's key. The file is in the Library's bucket first. A language alone is also the
-- file of its work on the International shelf, whose words and credits are left as they were edited.
comment on table public.quran_editions is
  'The Quran''s PDF editions by key: where the built file is kept, its hash and size, and the hash of the text and template it was built from. Written by publish_quran_edition and by pnpm db quran:pdf.';

-- Whether the person may build an edition: it is the Library's file and each language's words.
create function public.quran_edition_languages(p_key text)
  returns text[] language plpgsql stable set search_path to '' as $$
declare
  names text[] := string_to_array(p_key, '+');
  l text;
begin
  if names[cardinality(names)] = 'arabic' then names := names[1:cardinality(names) - 1]; end if;
  if coalesce(cardinality(names), 0) not between 1 and 2 or names[1] = names[2] then
    raise exception 'no such edition' using errcode = '22023';
  end if;
  foreach l in array names loop
    if l = 'arabic' or not exists (
      select from pg_catalog.pg_attribute a
      where a.attrelid = 'public.quran_chapters'::regclass and a.attname = 'title_' || l
        and a.attname <> 'title_transliterated' and not a.attisdropped) then
      raise exception 'no such edition' using errcode = '22023';
    end if;
  end loop;
  return names;
end $$;

create function public.publish_quran_edition(
  p_key text, p_hash text, p_size bigint, p_built_from text,
  p_title text, p_description text, p_position integer, p_meta jsonb)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  names text[] := public.quran_edition_languages(p_key);
  path text := 'retained/' || p_hash || '.pdf';
  l text;
  shelf uuid;
  work uuid;
begin
  if not public.can_contribute('library') then raise insufficient_privilege; end if;
  foreach l in array names loop
    if not public.can_contribute('quran-translations', l) then raise insufficient_privilege; end if;
  end loop;
  if p_hash !~ '^[0-9a-f]{64}$' or p_built_from !~ '^[0-9a-f]{64}$' then
    raise exception 'not a hash' using errcode = '22023';
  end if;
  if not exists (
    select from storage.objects o where o.bucket_id = 'library' and o.name = path
      and (o.metadata ->> 'size')::bigint = p_size and o.metadata ->> 'mimetype' = 'application/pdf') then
    raise exception 'its file is not kept' using errcode = 'P0002';
  end if;
  insert into public.quran_editions as e (key, storage_path, file_hash, size_bytes, built_from)
    values (p_key, path, p_hash, p_size, p_built_from)
    on conflict (key) do update set storage_path = excluded.storage_path, file_hash = excluded.file_hash,
      size_bytes = excluded.size_bytes, built_from = excluded.built_from;
  -- The Library lists a language once, without the Arabic; the reader opens the rest.
  if p_key <> names[1] then return; end if;
  select id into shelf from public.library_shelves where slug = 'international';
  if shelf is null then return; end if;
  insert into public.library_works as w (shelf_id, slug, title, format, status, access, authority, source_id,
      source_key, publisher, published_on, description, meta, position, ai_allowed)
    values (shelf, 'quran-the-final-testament-' || p_key, p_title, 'document', 'published', 'public', 'primary',
      'files', 'quran-pdf-' || p_key, 'WikiSubmission', current_date, p_description, p_meta, p_position, false)
    on conflict (slug) do update set published_on = excluded.published_on, revision = w.revision + 1
    returning id into work;
  delete from public.library_resources r where r.work_id = work and r.kind = 'pdf' and r.storage_path is distinct from path;
  insert into public.library_resources (work_id, kind, label, storage_path, file_hash, media_type, size_bytes)
    values (work, 'pdf', 'PDF', path, p_hash, 'application/pdf', p_size)
    on conflict (work_id, storage_path) do nothing;
end $$;

-- Two languages side by side are made because someone wanted them, and may be let go. A language
-- alone and with the Arabic are what the reader offers, so they are only ever built again.
create function public.remove_quran_edition(p_key text)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  names text[] := public.quran_edition_languages(p_key);
  l text;
begin
  if not public.can_contribute('library') then raise insufficient_privilege; end if;
  foreach l in array names loop
    if not public.can_contribute('quran-translations', l) then raise insufficient_privilege; end if;
  end loop;
  if cardinality(names) < 2 then raise exception 'the reader offers this edition' using errcode = '55000'; end if;
  delete from public.quran_editions where key = p_key;
  if not found then raise exception 'no such edition' using errcode = 'P0002'; end if;
end $$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('quran_edition_languages','publish_quran_edition','remove_quran_edition')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    if fn::text not like 'quran_edition_languages%' then
      execute format('grant execute on function %s to authenticated', fn);
    end if;
  end loop;
end $$;
