-- The dashboard's writes hold to what they mean (docs/Features/dashboard.md):
--
-- A recitation counts only files a player asks for, so a folder of padded names (002-005.mp3) or of
-- verses that do not exist (2-300.mp3) can no longer reach every verse's count and be published.
-- A translator granted a language saves its sura titles, which live in `title_<language>`.
-- A published track is unpublished before it is removed, and its files are left for a sweep.
-- A developer's day is the developer's, not the model's that wrote the day before.
-- Grants and open requests end when a profile leaves the contributor role, so a demotion takes
-- them away and a later promotion starts with none; a request is approved only for a contributor.

/*
 * How many of a reciter's verses are in the bucket, by sura: the dashboard's coverage, and the
 * check before a recitation is published. A file counts only under the name a player asks for,
 * `<reciter>/<chapter>-<verse>.mp3` with no leading zeros, and only for a verse the Quran has.
 */
create or replace function public.quran_reciter_files(p_reciter text)
  returns table (chapter_number integer, files integer)
  language plpgsql stable security definer
  set search_path = ''
  as $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  return query execute
    'select v.chapter_number, count(*)::integer
       from storage.objects o
       join public.quran_verses v
         on o.name = $1 || ''/'' || v.chapter_number || ''-'' || v.verse_number || ''.mp3''
      where o.bucket_id = ''quran-audio''
      group by 1 order by 1'
    using p_reciter;
end
$$;

/*
 * One field of the Quran's data changed: the table, the row's key ({"verse_id": "2:255"}, with
 * "word_index" for a word, or {"chapter_number": 2}), the column, the words it held when the page
 * was drawn and the words it holds now. A contributor changes a translation of the language they
 * are granted; a sura's title in it is the column `title_<language>`. The source words are a
 * developer's. A subtitle or footnote the verse has none of yet is added. Refused when the field
 * changed since it was read, so two people at one verse never overwrite each other. The change log
 * records it, as every content edit.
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
  if not public.can_contribute('quran-translations', case
    when p_table = 'quran_chapters' then regexp_replace(p_column, '^title_', '')
    else p_column
  end) then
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

/*
 * A track removed, once listeners no longer hear it. Its recording and cover stay in the bucket:
 * media is kept, and a file no track names is a sweep's to remove.
 */
create or replace function public.remove_music_track(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if exists (select 1 from public.music_tracks t where t.id = p_id and t.published) then
    raise exception 'a published track is unpublished before it is removed';
  end if;
  delete from public.music_tracks where id = p_id;
end
$$;

/*
 * A developer replaces a day's words, or writes one the worker did not, before it goes out. The
 * day is then the developer's: its model and prompt say so, as a day a developer writes first does.
 */
create or replace function public.save_quran_day(
  p_day date, p_theme text, p_verse text, p_heading text, p_reminder text
)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer replaces a day' using errcode = '42501';
  end if;
  if p_day < (now() at time zone 'utc')::date then
    raise exception 'a day that has gone out stays as it went' using errcode = '22023';
  end if;
  if not exists (select 1 from public.quran_verse_notes n where n.verse_id = p_verse) then
    raise exception 'the verse has no note to give as its overview' using errcode = '22023';
  end if;
  insert into public.quran_days as d (date, theme, verse_id, heading, reminder, model, prompt_version, edited_at)
  values (p_day, btrim(p_theme), p_verse, nullif(btrim(p_heading), ''), btrim(p_reminder), 'developer', 'edited', now())
  on conflict on constraint quran_days_pkey do update set
    theme = excluded.theme, verse_id = excluded.verse_id, heading = excluded.heading,
    reminder = excluded.reminder, model = excluded.model,
    prompt_version = excluded.prompt_version, edited_at = now();
end;
$$;

-- A developer or above approves a request, which grants it, or declines it. Grants are for
-- contributors, so a request is approved only while its maker is one.
create or replace function public.decide_contribution_request(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  req public.contribution_requests;
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above decides requests' using errcode = '42501';
  end if;
  if p_approve and not exists (
    select 1 from public.contribution_requests r join public.profiles p on p.id = r.profile_id
    where r.id = p_id and p.role = 'contributor'
  ) then
    raise exception 'grants are for contributors; developers and above edit everything' using errcode = '23514';
  end if;
  update public.contribution_requests r set
    status = case when p_approve then 'approved' else 'declined' end,
    decided_by = (select auth.uid()), decided_at = now()
  where r.id = p_id and r.status = 'pending'
  returning r.* into req;
  if not found then raise exception 'no open request' using errcode = 'P0002'; end if;
  if p_approve then
    insert into public.contribution_grants (profile_id, concern, scope, granted_by)
      values (req.profile_id, req.concern, req.scope, (select auth.uid()))
    on conflict do nothing;
  end if;
end;
$$;

-- A profile that leaves the contributor role leaves its grants and open requests with it: a member
-- has none, and a developer edits everything without them.
create function public.end_contributions() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  delete from public.contribution_grants g where g.profile_id = new.id;
  delete from public.contribution_requests r where r.profile_id = new.id and r.status = 'pending';
  return null;
end
$$;
revoke all on function public.end_contributions() from public, anon, authenticated;

create trigger profiles_end_contributions after update of role on public.profiles
  for each row when (old.role is distinct from new.role and new.role <> 'contributor')
  execute function public.end_contributions();

-- Grants left by a demotion before this trigger existed.
delete from public.contribution_grants g
  using public.profiles p where p.id = g.profile_id and p.role <> 'contributor';
delete from public.contribution_requests r
  using public.profiles p where p.id = r.profile_id and p.role <> 'contributor' and r.status = 'pending';
