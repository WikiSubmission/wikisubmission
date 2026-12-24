-- A sura in Studio follows its verses: whoever may change a recitation may have its file made again,
-- and the new file takes the place of the one before it in Storage, so its address never stands empty.
-- And each verse of a recitation in Studio can be had as a file of its own, from the recitation's own.

alter table public.quran_reciter_assets
  -- Who is making its file again, and how large that file is, until it is in.
  add column making uuid,
  add column coming bigint,
  -- It said where a file stood while it was taken down to be made again, which it no longer is.
  drop column stood;

-- Makes room for one sura's joined file and says which Studio file it is. A new one is a draft until
-- its file is in, and is its keeper's to add. One already there stays as it is until it is replaced.
create or replace function public.start_quran_reciter_sura(p_reciter text, p_chapter integer, p_bytes bigint, p_language text)
  returns uuid language plpgsql security definer set search_path to '' as $$
declare
  into_ public.quran_reciter_albums;
  file public.studio_assets;
  made uuid;
begin
  if not public.can_contribute('quran-recitations') then raise insufficient_privilege; end if;
  select * into into_ from public.quran_reciter_albums where reciter = p_reciter for update;
  if not found then raise exception 'no such collection' using errcode = 'P0002'; end if;
  select a.* into file from public.quran_reciter_assets s join public.studio_assets a on a.id = s.asset
    where s.reciter = p_reciter and s.chapter_number = p_chapter for update of a;
  if file.id is not null and file.mime is not null then
    update public.quran_reciter_assets set making = (select auth.uid()), coming = p_bytes where asset = file.id;
    return file.id;
  end if;
  if not public.studio_keeps(into_.album) then raise insufficient_privilege; end if;
  -- One that stopped before its first file was in.
  if file.id is not null then
    update public.studio_assets set bytes = p_bytes, uploaded_by = (select auth.uid()) where id = file.id;
    return file.id;
  end if;
  select public.start_studio_asset(into_.album, 'chapter-' || lpad(p_chapter::text, 3, '0') || '.mp3',
      p_bytes, 'sound', 'Chapter ' || p_chapter || ', ' || c.title_english, p_chapter) into made
    from public.quran_chapters c where c.chapter_number = p_chapter;
  if made is null then raise exception 'no such sura' using errcode = 'P0002'; end if;
  update public.studio_assets a set kind = 'Recitation', origin = into_.origin,
      description = 'Chapter ' || p_chapter || ' of the Quran in ' || p_language || ', recited by ' || r.name || '.',
      subjects = array[coalesce(nullif(r.short_name, ''), r.name), p_language, 'Quran'],
      uses = array['Narration']
    from public.quran_reciters r where a.id = made and r.id = p_reciter;
  insert into public.quran_reciter_assets (reciter, chapter_number, asset) values (p_reciter, p_chapter, made);
  return made;
end $$;

-- The joined file is in: a new one goes live, and one made again says its new length and stays put.
create or replace function public.finish_quran_reciter_sura(p_reciter text, p_chapter integer, p_made_of text)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  s public.quran_reciter_assets;
  held bigint;
begin
  if not public.can_contribute('quran-recitations') then raise insufficient_privilege; end if;
  select * into s from public.quran_reciter_assets
    where reciter = p_reciter and chapter_number = p_chapter for update;
  if not found then raise exception 'no such file' using errcode = 'P0002'; end if;
  if s.making is null then
    perform public.finish_studio_asset(s.asset);
    update public.studio_assets set state = 'review' where id = s.asset;
  else
    if s.making <> (select auth.uid()) then raise insufficient_privilege; end if;
    execute 'select (metadata->>''size'')::bigint from storage.objects where bucket_id = ''studio'' and name = $1'
      into held using s.asset::text;
    if held is distinct from s.coming then raise exception 'File missing or incomplete'; end if;
    update public.studio_assets set bytes = held where id = s.asset;
  end if;
  update public.quran_reciter_assets set made_of = p_made_of, making = null, coming = null where asset = s.asset;
end $$;

-- Every verse of what a guest may see of a recitation in Studio: of one sura's file, or of all of a
-- collection's. Each with its length and its mark in Storage, so it can be served and told apart
-- from the file it replaced. Null where the id is no recitation's.
create function public.studio_recitation(p_id uuid)
  returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  whose text;
  suras jsonb;
begin
  if to_regclass('storage.objects') is null then return null; end if;
  select s.reciter into whose from public.quran_reciter_assets s
    join public.studio_assets a on a.id = s.asset join public.quran_reciter_albums al on al.reciter = s.reciter
    where a.state = 'review' and (s.asset = p_id or al.album = p_id) limit 1;
  if whose is null then return null; end if;
  execute
    'select jsonb_agg(jsonb_build_object(''chapter'', chapter_number, ''verses'', verses) order by chapter_number)
       from (select s.chapter_number, jsonb_agg(jsonb_build_array(v.verse_number,
                 (o.metadata->>''size'')::bigint, coalesce(o.metadata->>''eTag'', o.updated_at::text)) order by v.verse_number) as verses
             from public.quran_reciter_assets s
             join public.quran_reciter_albums al on al.reciter = s.reciter
             join public.studio_assets a on a.id = s.asset and a.state = ''review''
             join public.quran_verses v on v.chapter_number = s.chapter_number
             join storage.objects o on o.bucket_id = ''quran-audio''
               and o.name = s.reciter || ''/'' || v.chapter_number || ''-'' || v.verse_number || ''.mp3''
             where s.reciter = $1 and (s.asset = $2 or al.album = $2)
             group by s.chapter_number) x'
    into suras using whose, p_id;
  return jsonb_build_object('reciter', whose, 'suras', coalesce(suras, '[]'::jsonb));
end $$;
revoke all on function public.studio_recitation(uuid) from public, anon, authenticated;
grant execute on function public.studio_recitation(uuid) to anon, authenticated;

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  -- Replacing a file is asked as both a new one and a change to the old, so both are allowed, to
  -- whoever was just given that one file to make again.
  create policy "Reciters' editors replace a sura's file" on storage.objects for insert to authenticated
    with check (bucket_id = 'studio' and (select public.can_contribute('quran-recitations'))
      and exists (select from public.quran_reciter_assets s
      where s.asset::text = name and s.making = (select auth.uid())));
  create policy "Reciters' editors change a sura's file" on storage.objects for update to authenticated
    using (bucket_id = 'studio' and (select public.can_contribute('quran-recitations'))
      and exists (select from public.quran_reciter_assets s
      where s.asset::text = name and s.making = (select auth.uid())))
    with check (bucket_id = 'studio' and (select public.can_contribute('quran-recitations'))
      and exists (select from public.quran_reciter_assets s
      where s.asset::text = name and s.making = (select auth.uid())));
end $$;
