-- A root's verses carry each verse's every word, as a sura's words do (quran_chapter_words): its
-- Arabic, transliteration, gloss, root and the root's first senses. The root's sheet had read
-- every verse's words in a request of its own as the card neared view, and the cards filled in
-- as the reader scrolled; a page of verses now arrives whole. The columns are added after the
-- ones a reader already reads, so a page built before this reads it as it did.

drop function public.quran_root_verses(text, text, text, integer, integer);

create function public.quran_root_verses(
  p_root text, p_form text default null, p_translation text default 'english', p_skip integer default 0,
  p_max_rows integer default 50
) returns table (chapter_number integer, verse_number integer, word_indexes integer[], arabic text[],
    glosses text[], body text, total bigint, verse_arabic text[], verse_transliterated text[],
    verse_glosses text[], verse_roots text[], verse_gists text[])
language plpgsql stable set search_path = '' as $$
begin
  if not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'quran_verses'
      and c.column_name = p_translation and c.data_type = 'text'
      and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
  ) then
    raise exception 'unknown translation %', p_translation;
  end if;
  if p_skip < 0 or p_max_rows < 1 or p_max_rows > 200 then
    return;
  end if;

  return query execute format($q$
    with hits as (
      select w.verse_id,
             array_agg(w.word_index order by w.word_index) as word_indexes,
             array_agg(w.arabic order by w.word_index) as arabic,
             array_agg(w.english order by w.word_index) as glosses
      from public.quran_words w
      where w.root_word = $1 and w.verse_number > 0
        and ($2 is null or public.arabic_form(w.arabic) = $2)
      group by w.verse_id
    ),
    counted as (
      select h.*, count(*) over () as total from hits h
    ),
    page as (
      select t.verse_index, t.verse_id, t.chapter_number, t.verse_number, c.word_indexes, c.arabic,
             c.glosses, t.%1$I as body, c.total
      from counted c
      join public.quran_verses t on t.verse_id = c.verse_id
      order by t.verse_index
      offset $3
      limit $4
    )
    select p.chapter_number, p.verse_number, p.word_indexes, p.arabic, p.glosses, p.body, p.total,
           v.arabic, v.transliterated, v.glosses, v.roots, v.gists
    from page p
    cross join lateral (
      select array_agg(w.arabic order by w.word_index) as arabic,
             array_agg(w.transliterated order by w.word_index) as transliterated,
             array_agg(w.english order by w.word_index) as glosses,
             array_agg(nullif(nullif(trim(w.root_word), '-'), '') order by w.word_index) as roots,
             -- The first two senses are enough for a glance, as a sura's words give them.
             array_agg(
               nullif(left(trim(array_to_string((string_to_array(w.meanings, ';'))[1:2], ';')), 80), '')
               order by w.word_index
             ) as gists
      from public.quran_words w
      where w.verse_id = p.verse_id
    ) v
    order by p.verse_index
  $q$, p_translation)
  using p_root, p_form, p_skip, p_max_rows;
end
$$;

comment on function public.quran_root_verses(text, text, text, integer, integer) is 'The numbered verses using a root, or one form of it, in book order, with the root''s words in each, the verse in one translation, and the verse''s every word as parallel arrays.';

revoke all on function public.quran_root_verses(text, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.quran_root_verses(text, text, text, integer, integer)
  to anon, authenticated, service_role;
