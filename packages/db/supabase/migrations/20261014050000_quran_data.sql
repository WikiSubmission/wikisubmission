-- The Quran's data as the dashboard changes it (docs/Features/quran-data.md): one checked way to
-- change any of its words, what a language holds so far, and its recitations.

-- A subtitle or a footnote in one language is a new row where the verse has none yet, so every
-- language of those rows starts empty, as a language with nothing written yet is everywhere.
do $$
declare t text; c text;
begin
  foreach t in array array['quran_subtitles', 'quran_footnotes'] loop
    for c in
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = t and data_type = 'text' and column_name <> 'verse_id'
    loop
      execute format('alter table public.%I alter column %I set default %L', t, c, '');
    end loop;
  end loop;
end
$$;

-- What a change may name: the row's key by table, and the words no translator changes (the
-- Arabic, its transliteration, the English it is translated from, and the words' analysis),
-- which are a developer's.
create or replace function public.quran_row_keys(p_table text)
  returns text[]
  language sql immutable
  set search_path = ''
  as $$
  select case p_table
    when 'quran_verses' then array['verse_id']
    when 'quran_subtitles' then array['verse_id']
    when 'quran_footnotes' then array['verse_id']
    when 'quran_words' then array['verse_id', 'word_index']
    when 'quran_chapters' then array['chapter_number']
  end;
$$;

revoke all on function public.quran_row_keys(text) from public, anon, authenticated;

/*
 * One field of the Quran's data changed: the table, the row's key ({"verse_id": "2:255"}, with
 * "word_index" for a word, or {"chapter_number": 2}), the column, the words it held when the page
 * was drawn and the words it holds now. A contributor changes a translation; the source words
 * are a developer's. A subtitle or footnote the verse has none of yet is added. Refused when the
 * field changed since it was read, so two people at one verse never overwrite each other. The
 * change log records it, as every content edit.
 */
create or replace function public.save_quran_text(
  p_table text, p_key jsonb, p_column text, p_was text, p_value text
)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  keys text[] := public.quran_row_keys(p_table);
  source text[] := array['english', 'arabic', 'arabic_clean', 'transliterated', 'root_word',
    'meanings', 'title_english', 'title_arabic', 'title_transliterated'];
  k text;
  matched text;
  held text;
  found integer;
begin
  if keys is null then raise exception 'no such table: %', p_table; end if;
  if not public.has_role('contributor') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_column = any(source) and not public.has_role('developer') then
    raise exception 'only a developer may change the source words' using errcode = '42501';
  end if;
  if p_column = any(keys || array['chapter_number', 'verse_number', 'verse_index', 'word_index'])
    or not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = p_table and column_name = p_column
        and data_type = 'text')
  then
    raise exception 'no such field: %', p_column;
  end if;
  foreach k in array keys loop
    if p_key ->> k is null then raise exception 'the key needs %', k; end if;
  end loop;
  select string_agg(format('%I = %L', u.name, p_key ->> u.name), ' and ') into matched
    from unnest(keys) as u(name);

  execute format('select %I from public.%I where %s for update', p_column, p_table, matched)
    into held;
  get diagnostics found = row_count;
  if found = 0 then
    if p_table not in ('quran_subtitles', 'quran_footnotes') then
      raise exception 'no such row' using errcode = 'P0002';
    end if;
    execute format(
      'insert into public.%I (verse_id, chapter_number, verse_number)
         select verse_id, chapter_number, verse_number from public.quran_verses where verse_id = %L',
      p_table, p_key ->> 'verse_id');
    get diagnostics found = row_count;
    if found = 0 then raise exception 'no such verse' using errcode = 'P0002'; end if;
    held := '';
  end if;
  if coalesce(held, '') <> coalesce(p_was, '') then
    raise exception 'changed since the page was drawn' using errcode = '40001';
  end if;
  execute format('update public.%I set %I = %L where %s',
    p_table, p_column, btrim(coalesce(p_value, '')), matched);
end
$$;

revoke all on function public.save_quran_text(text, jsonb, text, text, text) from public, anon;
grant execute on function public.save_quran_text(text, jsonb, text, text, text) to authenticated;

/*
 * How far each language has come, for the contributors' list of languages: the verses with
 * words, the subtitles and footnotes it has of those English has, and the sura titles. The
 * languages are columns, so each is checked to be one before it is read.
 */
create or replace function public.quran_language_progress(p_languages text[])
  returns table (language text, verses integer, subtitles integer, footnotes integer, titles integer)
  language plpgsql stable security definer
  set search_path = ''
  as $$
declare l text;
begin
  foreach l in array p_languages loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'quran_verses' and column_name = l
        and data_type = 'text')
      or l in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
    then
      raise exception 'no such language: %', l;
    end if;
    return query execute format(
      'select %1$L::text,
         (select count(*)::integer from public.quran_verses where btrim(%1$I) <> %2$L),
         (select count(*)::integer from public.quran_subtitles where btrim(english) <> %2$L and btrim(%1$I) <> %2$L),
         (select count(*)::integer from public.quran_footnotes where btrim(english) <> %2$L and btrim(%1$I) <> %2$L),
         (select count(*)::integer from public.quran_chapters where btrim(%3$I) <> %2$L)',
      l, '', 'title_' || l);
  end loop;
end
$$;

revoke all on function public.quran_language_progress(text[]) from public, anon;
grant execute on function public.quran_language_progress(text[]) to authenticated;

/*
 * Where a contributor goes next in a language: the first verse from `p_from` on (in the book's
 * order, by verse_index) that is missing its words, or a subtitle or footnote English has; null
 * when nothing from there on is missing.
 */
create or replace function public.quran_language_next(p_language text, p_from integer default 0)
  returns text
  language plpgsql stable security definer
  set search_path = ''
  as $$
declare found text;
begin
  perform 1 from public.quran_language_progress(array[p_language]);
  execute format(
    'select v.verse_id from public.quran_verses v
       left join public.quran_subtitles s on s.verse_id = v.verse_id
       left join public.quran_footnotes f on f.verse_id = v.verse_id
     where v.verse_index >= %2$s
       and (btrim(v.%1$I) = %3$L
         or (btrim(coalesce(s.english, %3$L)) <> %3$L and btrim(s.%1$I) = %3$L)
         or (btrim(coalesce(f.english, %3$L)) <> %3$L and btrim(f.%1$I) = %3$L))
     order by v.verse_index limit 1',
    p_language, p_from, '')
    into found;
  return found;
end
$$;

revoke all on function public.quran_language_next(text, integer) from public, anon;
grant execute on function public.quran_language_next(text, integer) to authenticated;

/*
 * The viewer's own work in a language: the verse they last changed in it, and how many fields of
 * it they changed today (UTC). Read from the change log, which only a developer reads whole.
 */
create or replace function public.quran_language_mine(p_language text)
  returns table (last_verse text, today integer)
  language sql stable security definer
  set search_path = ''
  as $$
  with mine as (
    select c.row_key ->> 'verse_id' as verse, c.changed_at
    from public.content_changes c
    where c.actor = auth.uid()
      and c.table_name in ('quran_verses', 'quran_subtitles', 'quran_footnotes')
      and c.column_name = p_language
  )
  select
    (select verse from mine order by changed_at desc limit 1),
    (select count(*)::integer from mine where changed_at >= date_trunc('day', now()));
$$;

revoke all on function public.quran_language_mine(text) from public, anon;
grant execute on function public.quran_language_mine(text) to authenticated;

-- Recitations: a reciter's verses, one file each, in the public `quran-audio` bucket at
-- `<reciter>/<chapter>-<verse>.mp3`. The reciter's id is its folder: `<language>-<name>`.
create table public.quran_reciters (
  id text primary key check (id ~ '^[a-z]+-[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- 'arabic', or the translation the recitation reads (a column of quran_verses).
  language text not null check (language ~ '^[a-z]+$'),
  position integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.quran_reciters is
  'The Quran''s recitations, one file a verse at quran-audio/<id>/<chapter>-<verse>.mp3. Content: rows live in production; readers hear the published ones.';

alter table public.quran_reciters enable row level security;

create policy "Published recitations are public to read" on public.quran_reciters
  for select using (published or (select public.has_role('contributor')));

grant select on table public.quran_reciters to anon, authenticated, drift_reader;
grant all on table public.quran_reciters to service_role;

create trigger quran_reciters_touch before update on public.quran_reciters
  for each row execute function public.touch_updated_at();
create trigger quran_reciters_record_changes after insert or delete or update on public.quran_reciters
  for each row execute function public.record_content_change();
create trigger quran_reciters_refuse_truncate before truncate on public.quran_reciters
  for each statement execute function public.refuse_content_truncate();

/*
 * How many of a reciter's verses are in the bucket, by sura: the dashboard's coverage, and the
 * check before a recitation is published. Only files named for a verse count.
 */
create or replace function public.quran_reciter_files(p_reciter text)
  returns table (chapter_number integer, files integer)
  language plpgsql stable security definer
  set search_path = ''
  as $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  return query execute
    'select split_part(split_part(name, ''/'', 2), ''-'', 1)::integer, count(*)::integer
       from storage.objects
      where bucket_id = ''quran-audio'' and name ~ (''^'' || $1 || ''/[0-9]+-[0-9]+\.mp3$'')
      group by 1 order by 1'
    using p_reciter;
end
$$;

revoke all on function public.quran_reciter_files(text) from public, anon;
grant execute on function public.quran_reciter_files(text) to authenticated;

/*
 * A recitation added or changed by a contributor: its name, language, place and whether readers
 * hear it. It is published only once every verse has its file.
 */
create or replace function public.save_quran_reciter(p_id text, p_patch jsonb, p_fresh boolean default false)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  k text;
  present boolean;
  held integer;
  needed integer;
begin
  if not public.has_role('contributor') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'language', 'position', 'published') then
      raise exception 'no such field: %', k;
    end if;
  end loop;
  select exists (select 1 from public.quran_reciters r where r.id = p_id) into present;
  if present and p_fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not present then
    if not p_fresh then raise exception 'no such recitation' using errcode = 'P0002'; end if;
    insert into public.quran_reciters (id, name, language)
    values (p_id, btrim(p_patch ->> 'name'), coalesce(p_patch ->> 'language', 'arabic'));
  end if;
  if (p_patch ->> 'published')::boolean then
    select coalesce(sum(files), 0) into held from public.quran_reciter_files(p_id);
    select count(*) into needed from public.quran_verses;
    if held < needed then
      raise exception 'a recitation is published once every verse has its file (% of %)', held, needed;
    end if;
  end if;
  update public.quran_reciters r set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else r.name end,
    language = case when p_patch ? 'language' then p_patch ->> 'language' else r.language end,
    position = case when p_patch ? 'position' then (p_patch ->> 'position')::integer else r.position end,
    published = case when p_patch ? 'published' then (p_patch ->> 'published')::boolean else r.published end
  where r.id = p_id;
end
$$;

revoke all on function public.save_quran_reciter(text, jsonb, boolean) from public, anon;
grant execute on function public.save_quran_reciter(text, jsonb, boolean) to authenticated;

-- The bucket, where the Storage service runs: public, so a reader's player streams a verse
-- straight from it; contributors add, replace and remove files.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Storage is not running here; the recitations'' bucket is left out.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('quran-audio', 'quran-audio', true, 26214400, array['audio/mpeg'])
  on conflict (id) do update set public = excluded.public,
    file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "Contributors read recitation files" on storage.objects;
  drop policy if exists "Contributors add recitation files" on storage.objects;
  drop policy if exists "Contributors replace recitation files" on storage.objects;
  drop policy if exists "Contributors remove recitation files" on storage.objects;
  create policy "Contributors read recitation files" on storage.objects
    for select to authenticated
    using (bucket_id = 'quran-audio' and (select public.has_role('contributor')));
  create policy "Contributors add recitation files" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'quran-audio' and (select public.has_role('contributor')));
  create policy "Contributors replace recitation files" on storage.objects
    for update to authenticated
    using (bucket_id = 'quran-audio' and (select public.has_role('contributor')))
    with check (bucket_id = 'quran-audio' and (select public.has_role('contributor')));
  create policy "Contributors remove recitation files" on storage.objects
    for delete to authenticated
    using (bucket_id = 'quran-audio' and (select public.has_role('contributor')));
end
$$;
