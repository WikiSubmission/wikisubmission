-- A word in quotes stands whole. The verse and appendix searches matched each word as a run of
-- letters anywhere, so "read" found bread, already and spread beside it, and a reader asking for
-- the word itself had no way to say so. A word that opens with a quote must begin a word of the
-- text, one that closes with a quote must end one, so "read" finds read alone and "the merciful"
-- finds the phrase with the first and last words whole. The quotes are not themselves searched
-- for; without them a word matches as it did. The whole phrase bonus reads the phrase without
-- its quotes.

create or replace function public.search_quran(
  p_words text[], p_phrase text, p_translation text, p_segment text, p_only_chapter integer default null,
  p_max_rows integer default 100
) returns table (chapter_number integer, verse_number integer, body text, score integer, total bigint)
language plpgsql stable set search_path = '' as $$
declare
  tbl text;
  words text[] := p_words[1:12];
  max_rows integer := greatest(1, least(p_max_rows, 500));
begin
  tbl := case p_segment
    when 'verses' then 'quran_verses'
    when 'subtitles' then 'quran_subtitles'
    when 'footnotes' then 'quran_footnotes'
  end;
  if tbl is null then
    raise exception 'unknown segment %', p_segment;
  end if;
  if not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = tbl and c.column_name = p_translation
      and c.data_type = 'text'
  ) then
    raise exception 'unknown translation %', p_translation;
  end if;
  if not exists (select 1 from unnest(words) as w where length(btrim(w, '"')) > 0) then
    return;
  end if;

  -- core is the word without the punctuation around it, which a whole-word match cannot start
  -- or end on; inside the pattern every character but a letter or digit is escaped. A word that
  -- opens with a quote must begin a word of the text (\m), one that closes with a quote must end
  -- one (\M); a word with neither matches anywhere. offset 0 keeps the folded text a column,
  -- computed once a row, rather than an expression the planner copies into the filter and the score.
  return query execute format($q$
    with wanted as (
      select f.w,
             replace(replace(replace(f.inner, '\', '\\'), '%%', '\%%'), '_', '\_') as pattern,
             regexp_replace(f.inner, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') as core,
             f.heads, f.tails
      from unnest($1) as u(w)
      cross join lateral (
        select public.search_fold(u.w) as w,
               btrim(public.search_fold(u.w), '"') as inner,
               left(u.w, 1) = '"' as heads,
               right(u.w, 1) = '"' and length(u.w) > 1 as tails
      ) as f
      where length(f.inner) > 0
    ),
    anchored as (
      select w.*,
        (case when w.heads then '\m' else '' end)
          || regexp_replace(w.core, '([^[:alnum:]])', '\\\1', 'g')
          || (case when w.tails then '\M' else '' end) as word_re
      from wanted w
    ),
    matched as (
      select t.chapter_number, t.verse_number, t.%1$I as body, f.l
      from public.%2$I as t
      cross join lateral (select public.search_fold(t.%1$I) as l offset 0) as f
      where ($3 is null or t.chapter_number = $3)
        and not exists (
          select 1 from anchored a
          where case
            when a.heads or a.tails then length(a.core) = 0 or f.l !~ a.word_re
            else f.l not like '%%' || a.pattern || '%%'
          end)
    ),
    scored as (
      select m.chapter_number, m.verse_number, m.body,
        (case when length(replace(public.search_fold($2), '"', '')) > 0
              and m.l like '%%' || replace(replace(replace(replace(public.search_fold($2), '"', ''), '\', '\\'), '%%', '\%%'), '_', '\_') || '%%'
         then 100 else 0 end)
        + 10 * (
          select coalesce(sum(regexp_count(m.l, '\m' || regexp_replace(wanted.core, '([^[:alnum:]])', '\\\1', 'g') || '\M')), 0)
          from wanted
          where length(wanted.core) > 1
        ) as score,
        count(*) over () as total
      from matched m
    )
    select s.chapter_number, s.verse_number, s.body, s.score::integer, s.total
    from scored s
    order by s.score desc, s.chapter_number, s.verse_number
    limit $4
  $q$, p_translation, tbl)
  using words, p_phrase, p_only_chapter, max_rows;
end
$$;

create or replace function public.search_quran_documents(p_words text[], p_phrase text, p_max_rows integer default 100)
  returns table (document text, appendix_number integer, title text, block integer, page text, body text,
    score integer, total bigint)
language sql stable set search_path = '' as $$
  with wanted as (
    select f.inner as w,
           replace(replace(replace(f.inner, '\', '\\'), '%', '\%'), '_', '\_') as pattern,
           regexp_replace(f.inner, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') as core,
           f.heads, f.tails
    from unnest(p_words[1:12]) as u(w)
    cross join lateral (
      select btrim(public.search_fold(u.w), '"') as inner,
             left(u.w, 1) = '"' as heads,
             right(u.w, 1) = '"' and length(u.w) > 1 as tails
    ) as f
    where length(f.inner) > 0
  ),
  anchored as (
    select w.*,
      (case when w.heads then '\m' else '' end)
        || regexp_replace(w.core, '([^[:alnum:]])', '\\\1', 'g')
        || (case when w.tails then '\M' else '' end) as word_re
    from wanted w
  ),
  hits as (
    select b.document, b.position, b.page, b.plain as body, public.search_fold(b.plain) as l
    from public.quran_document_blocks b
    where exists (select 1 from wanted)
      and b.plain <> ''
  ),
  matched as (
    select h.* from hits h
    where not exists (
      select 1 from anchored a
      where case
        when a.heads or a.tails then length(a.core) = 0 or h.l !~ a.word_re
        else h.l not like '%' || a.pattern || '%'
      end)
  ),
  scored as (
    select h.document, h.position, h.page, h.body,
      (case when length(replace(public.search_fold(p_phrase), '"', '')) > 0
            and h.l like '%' || replace(replace(replace(replace(public.search_fold(p_phrase), '"', ''), '\', '\\'), '%', '\%'), '_', '\_') || '%'
       then 100 else 0 end)
      + 10 * (
        select coalesce(sum((length(h.l) - length(replace(h.l, wanted.w, ''))) / length(wanted.w)), 0)
        from wanted
      ) as score,
      count(*) over () as total
    from matched h
  )
  select s.document, d.appendix_number, d.title, s.position, s.page, s.body, s.score::integer, s.total
  from scored s
  join public.quran_documents d on d.key = s.document
  order by d.position, s.position
  limit greatest(1, least(p_max_rows, 500))
$$;
