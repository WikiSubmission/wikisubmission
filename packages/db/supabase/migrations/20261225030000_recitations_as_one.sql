-- A recitation in Studio is seen as its collection and never by its suras, which would fill every
-- list there with a hundred files of one voice. Its suras follow the book, and its title says its
-- language first, since the voices of several languages stand side by side (docs/Features/studio.md).

-- The collections that are recitations, in the order readers are offered them: a language after another
-- as each first comes, and its voices in theirs. A guest is told of those with something live alone.
create function public.studio_recited()
returns table (album uuid, place bigint)
language sql stable security definer set search_path = '' as $$
  select r.album, row_number() over (order by r.first, r.language, r.position, r.id)
  from (
    select s.album, q.id, q.language, q.position, min(q.position) over (partition by q.language) as first
    from public.quran_reciter_albums s join public.quran_reciters q on q.id = s.reciter
  ) r
  where (select public.has_role('contributor'))
    or exists (select from public.studio_assets a where a.album = r.album and a.state = 'review')
$$;
revoke all on function public.studio_recited() from public;
grant execute on function public.studio_recited() to anon, authenticated, service_role;

drop function public.studio_files(text[], text, text, text);
create function public.studio_files(p_states text[], p_shelf text default null, p_query text default '',
  p_about text default '')
returns table (id uuid, album uuid, created_at timestamptz, turn bigint, recited boolean)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.album, a.created_at,
    row_number() over (partition by a.album order by a.place nulls last, a.created_at desc, a.id),
    r.album is not null
  from public.studio_assets a
  left join public.studio_albums al on al.id = a.album
  left join public.studio_recited() r on r.album = a.album
  where a.state = any (p_states)
    and (p_shelf is null or case when p_shelf = 'archives' then a.archival else a.medium = p_shelf end)
    and (btrim(p_about) = '' or exists (
      select from unnest(a.subjects) s where lower(s) = lower(btrim(p_about))))
    and (btrim(p_query) = '' or strpos(lower(concat_ws(chr(10),
      a.title, al.title, a.style, a.filename, a.description, a.credit, a.source, a.kind, a.origin,
      array_to_string(a.subjects || a.moods || a.themes || a.uses, chr(10))
    )), lower(btrim(p_query))) > 0)
$$;

-- `place` is a recitation's among the others, and null for any other collection.
drop function public.studio_fold(text[], text, text, text);
create function public.studio_fold(p_states text[], p_shelf text default null, p_query text default '',
  p_about text default '')
returns table (album uuid, pieces bigint, firsts uuid[], newest timestamptz, place bigint)
language sql stable security invoker set search_path = '' as $$
  select a.album, count(*),
    (array_agg(a.id order by a.style,
      case when al.sort_by = 'custom' then a.place end nulls last,
      case when al.sort_by = 'name' then a.title end,
      case when al.sort_by = 'newest' then a.created_at end desc,
      a.created_at, a.id))[1:4],
    max(a.created_at),
    r.place
  from public.studio_files(p_states, p_shelf, p_query, p_about) f
  join public.studio_assets a on a.id = f.id
  join public.studio_albums al on al.id = a.album
  left join public.studio_recited() r on r.album = a.album
  group by a.album, r.place
$$;
revoke all on function public.studio_files(text[], text, text, text), public.studio_fold(text[], text, text, text) from public;
grant execute on function public.studio_files(text[], text, text, text), public.studio_fold(text[], text, text, text)
  to anon, authenticated, service_role;

-- Suras stand by their number. The newest first, the usual order, set the last one before the first.
create or replace function public.offer_quran_reciter(p_reciter text, p_title text, p_origin text, p_credit text, p_source text, p_rights text, p_terms text, p_ai_label boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not (public.can_contribute('quran-recitations') and public.can_contribute('studio')) then
    raise insufficient_privilege;
  end if;
  if not exists (select from public.quran_reciters where id = p_reciter) then
    raise exception 'no such recitation' using errcode = 'P0002';
  end if;
  if p_rights = 'pending' or btrim(p_credit) = '' or btrim(p_source) = '' or btrim(p_terms) = '' then
    raise exception 'say what allows its use' using errcode = '23514';
  end if;
  insert into public.studio_albums (shelf, title, credit, source, rights, terms, ai_label, language, picture_path, sort_by)
    select 'sound', btrim(p_title), btrim(p_credit), btrim(p_source), p_rights, btrim(p_terms),
      p_ai_label, r.language, r.picture_path, 'custom'
    from public.quran_reciters r where r.id = p_reciter
    returning id into made;
  insert into public.quran_reciter_albums (reciter, album, origin) values (p_reciter, made, p_origin);
  return made;
end $$;

-- A title that still says the voice and the language follows them. One reworded in Studio is left alone.
create function public.name_quran_reciter_album()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.studio_albums al
    set title = 'The Quran in ' || initcap(new.language) || ', recited by ' || new.name
    from public.quran_reciter_albums s
    where s.reciter = new.id and al.id = s.album
      and al.title = 'The Quran in ' || initcap(old.language) || ', recited by ' || old.name;
  return null;
end $$;
revoke all on function public.name_quran_reciter_album() from public, anon, authenticated;
create trigger name_quran_reciter_album after update of name, language on public.quran_reciters
  for each row when (old.name is distinct from new.name or old.language is distinct from new.language)
  execute function public.name_quran_reciter_album();
