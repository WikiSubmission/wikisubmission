-- Each topic's, theme's and figure's opening, for a list of them to say what each holds: the start
-- of its account (`quran_overviews`), its italics' marks and footnote numbers taken out and cut at
-- a word, which the list shortens to its own lines. A topic without an account has no row.

create function public.library_topic_lines()
 returns table (slug text, line text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select t.slug,
    case when length(a.flat) > 280
      then regexp_replace(left(a.flat, 281), '\s+\S*$', '')
      else a.flat end
  from public.library_topics t
  join public.quran_overviews o on o.kind = t.kind and o.name = t.title
  cross join lateral (
    select btrim(regexp_replace(
      regexp_replace(replace(left(o.text, 600), '*', ''), '(\s*[⁰¹²³⁴⁵⁶⁷⁸⁹])+', '', 'g'),
      '\s+', ' ', 'g')) as flat
  ) a
  where a.flat <> '';
$function$;

comment on function public.library_topic_lines() is 'The opening of each topic''s account, word-bounded, for a list of topics to show under each name.';

revoke all on function public.library_topic_lines() from public;
grant execute on function public.library_topic_lines() to anon, authenticated, service_role;
