-- The verses a recitation has, for readers. A recitation still being recorded lacks some, and a
-- player that reaches one says so and offers the ones there are, sura by sura, to play together.
-- Only a published recitation answers; one being prepared stays the contributor's, who counts its
-- files with quran_reciter_files. A file counts under the name a player asks for alone, for a
-- verse the Quran has, or as verse 0 for the unnumbered opening of every sura but the first,
-- whose Basmalah is its verse 1, and the ninth, which has none.

/*
 * Each sura a published recitation has any verse of, with the verses it has, in order.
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
             union all
             select chapter_number, 0 from public.quran_chapters where chapter_number not in (1, 9)) v
         on o.name = $1 || ''/'' || v.chapter_number || ''-'' || v.verse_number || ''.mp3''
      where o.bucket_id = ''quran-audio''
      group by 1 order by 1'
    using p_reciter;
end
$$;

revoke all on function public.quran_recorded(text) from public;
grant execute on function public.quran_recorded(text) to anon, authenticated;
