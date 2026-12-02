-- Bookmark tags: words a person files their bookmarks under, optional, so a list can be narrowed
-- to one. The old iOS app filed each bookmark under at most one category, which the new app brings
-- over as a tag. At most ten a bookmark, each at most 40 characters on one line, single spaced and
-- trimmed, and no two the same but for case.
--
-- set_bookmark takes them as a new last argument, p_tags, with a default, so a call that names
-- only the earlier arguments resolves to it as before. The old signature goes in the same step:
-- two overloads would make every such call ambiguous.

-- Whether a list of tags is one the table holds.
create function public.bookmark_tags_hold(tags text[]) returns boolean
  language sql
  immutable
  set search_path = ''
as $$
  select cardinality(tags) <= 10
    and not exists (
      select 1 from unnest(tags) t
      where t is null or char_length(t) > 40 or t !~ '^\S( ?\S)*$'
    )
    and (select count(distinct lower(t)) from unnest(tags) t) = cardinality(tags);
$$;
revoke all on function public.bookmark_tags_hold(text[]) from public, anon, authenticated;

-- Tags as a person typed them, made into ones the table holds: each trimmed and single spaced,
-- the empty ones dropped, and a second spelling of one (by case) dropped, in the order given.
-- Neither cut nor capped: a tag too long or an eleventh is the check's to refuse.
create function public.bookmark_tags(tags text[]) returns text[]
  language sql
  immutable
  set search_path = ''
as $$
  select coalesce(array_agg(tag order by i), '{}')
  from (
    select distinct on (lower(tag)) tag, i
    from unnest(tags) with ordinality as u (raw, i),
      lateral (select regexp_replace(regexp_replace(raw, '\s+', ' ', 'g'), '^ | $', '', 'g') as tag) n
    where tag <> ''
    order by lower(tag), i
  ) d;
$$;
revoke all on function public.bookmark_tags(text[]) from public, anon, authenticated;

alter table public.bookmarks
  add column tags text[] not null default '{}'
  constraint bookmarks_tags_check check (public.bookmark_tags_hold(tags));

comment on column public.bookmarks.tags is
  'Words the owner files the bookmark under, at most ten, each at most 40 characters, unique but for case.';

drop function public.set_bookmark(text, text, text, timestamptz);

/*
 * Keeps a bookmark for the one signed in, or changes the one kept. A null note keeps the note
 * there is, and null tags keep the tags (none, on a new bookmark); either given replaces it.
 * `p_created_at` dates a new bookmark, so one kept on a phone or in a browser before signing in
 * keeps its time when it is merged up; a time ahead of now is taken as now. An existing bookmark
 * keeps its date. At most 5,000 bookmarks an account; a change to one already kept is not a new one.
 */
create function public.set_bookmark(
  p_kind text,
  p_ref text,
  p_note text default null,
  p_created_at timestamptz default null,
  p_tags text[] default null
) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
  tidy constant text[] := case when p_tags is not null then public.bookmark_tags(p_tags) end;
begin
  if me is null then
    raise exception 'Sign in to keep bookmarks.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.bookmarks where user_id = me and kind = p_kind and ref = p_ref) then
    perform pg_advisory_xact_lock(hashtext('set_bookmark:' || me::text));
    if (select count(*) from public.bookmarks where user_id = me) >= 5000 then
      raise exception 'five thousand bookmarks' using errcode = '54000';
    end if;
  end if;
  insert into public.bookmarks as b (user_id, kind, ref, note, tags, created_at, updated_at)
    values (me, p_kind, p_ref, coalesce(p_note, ''), coalesce(tidy, '{}'),
      least(coalesce(p_created_at, now()), now()), now())
    on conflict (user_id, kind, ref) do update
      set note = coalesce(p_note, b.note), tags = coalesce(tidy, b.tags), updated_at = now()
      where (p_note is not null and b.note is distinct from p_note)
        or (tidy is not null and b.tags is distinct from tidy);
end;
$$;
comment on function public.set_bookmark(text, text, text, timestamptz, text[]) is
  'Keeps a bookmark for the signed-in person, or changes its note or its tags.';

revoke all on function public.set_bookmark(text, text, text, timestamptz, text[]) from public, anon;
grant execute on function public.set_bookmark(text, text, text, timestamptz, text[]) to authenticated;
