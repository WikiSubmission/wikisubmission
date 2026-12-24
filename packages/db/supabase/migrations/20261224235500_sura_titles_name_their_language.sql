-- A sura in Studio says its language in its title, where rows and downloads are told apart by it.
-- Those already made keep the titles they have.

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
      p_bytes, 'sound', 'Chapter ' || p_chapter || ', ' || c.title_english || ' (' || p_language || ')', p_chapter) into made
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
