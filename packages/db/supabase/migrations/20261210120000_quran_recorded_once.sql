-- A sura's opening counts once in the verses a recitation has. The Quran's verses keep each
-- opening as verse 0 where they hold it, and the chapters add one for every sura but the first
-- and the ninth, so a union that kept both listed verse 0 twice: a player offering the verses
-- there are queued the opening twice and played it twice.

/*
 * Each sura a published recitation has any verse of, with the verses it has, in order, each once.
 */
create or replace function public.quran_recorded(p_reciter text)
  returns table (chapter_number integer, verses integer[])
  language plpgsql stable security definer
  set search_path = ''
  as $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  if not exists (select 1 from public.quran_reciters r where r.id = p_reciter and r.published) then
    return;
  end if;
  return query execute
    'select v.chapter_number, array_agg(v.verse_number order by v.verse_number)
       from storage.objects o
       join (select chapter_number, verse_number from public.quran_verses
             union
             select chapter_number, 0 from public.quran_chapters where chapter_number not in (1, 9)) v
         on o.name = $1 || ''/'' || v.chapter_number || ''-'' || v.verse_number || ''.mp3''
      where o.bucket_id = ''quran-audio''
      group by 1 order by 1'
    using p_reciter;
end
$$;

revoke all on function public.quran_recorded(text) from public;
grant execute on function public.quran_recorded(text) to anon, authenticated;
