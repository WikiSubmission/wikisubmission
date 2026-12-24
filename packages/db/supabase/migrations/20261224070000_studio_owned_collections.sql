-- Every Studio file belongs to a collection, and every collection to a category. Whoever starts one
-- keeps it: they say whether others may add to it, and what its files start on. A contributor
-- changes their own collections and the files they added; a developer or above may change any.
alter table public.studio_albums
  add column owner uuid references public.profiles (id) on delete set null default auth.uid(),
  add column open boolean not null default false,
  add column credit text not null default '' check (length(credit) <= 300),
  add column source text not null default '' check (length(source) <= 300),
  add column rights text not null default 'pending'
    check (rights in ('pending','reference','original','permission','licensed','public_domain')),
  add column terms text not null default 'Free to use with credit' check (length(terms) <= 300);
-- Closing an account finds the collections it kept.
create index studio_albums_owner_idx on public.studio_albums (owner);

-- A file added before this is filed first: nothing here chooses a collection for one.
alter table public.studio_assets
  alter column album set not null,
  drop constraint studio_assets_album_fkey,
  add constraint studio_assets_album_fkey foreign key (album) references public.studio_albums (id);

-- Who keeps a collection is an account, which no guest reads. Whom it credits is what they see.
revoke select on public.studio_albums from anon;
grant select (id, title, shelf, credit, terms, created_at) on public.studio_albums to anon;

-- Whether the caller keeps a collection, and whether a file is theirs to change.
create function public.studio_keeps(p_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('developer') or (public.can_contribute('studio') and exists (
    select from public.studio_albums where id = p_album and owner = (select auth.uid())))
$$;
create function public.studio_edits(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_contribute('studio') and exists (select from public.studio_assets a
    where a.id = p_id and (a.uploaded_by = (select auth.uid()) or public.studio_keeps(a.album)))
$$;

-- Refuses a collection the caller may not add to, and a file that is not of its category. The
-- archives take any medium, since they say where a thing is from.
create function public.studio_admits(p_album uuid, p_medium text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  al public.studio_albums;
begin
  select * into al from public.studio_albums where id = p_album;
  if not public.can_contribute('studio') or al.id is null
    or not (al.open or public.studio_keeps(p_album)) then raise insufficient_privilege; end if;
  if al.shelf <> 'archives' and al.shelf <> p_medium then
    raise exception 'It is of another category' using errcode = '23514';
  end if;
end $$;

drop function public.studio_album(text, text);
create function public.start_studio_album(p_shelf text, p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  -- What the community shares was made by others, so no terms are said for it.
  insert into public.studio_albums (shelf, title, terms)
    values (p_shelf, btrim(p_title), case when p_shelf = 'community' then '' else 'Free to use with credit' end)
    returning id into made;
  return made;
end $$;

-- What is said of a collection is said of its files: each that says what the collection said
-- before says the new thing, and one that differs is left alone. A blank is filled only on the
-- keeper's own files, since someone else's credit is theirs to give. Answers how many changed.
drop function public.rename_studio_album(uuid, text);
create function public.save_studio_album(p_id uuid, p_title text, p_open boolean, p_credit text,
  p_source text, p_rights text, p_terms text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  was public.studio_albums;
  now_ public.studio_albums;
  changed integer;
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  select * into strict was from public.studio_albums where id = p_id for update;
  update public.studio_albums set title = btrim(p_title), open = p_open, credit = btrim(p_credit),
    source = btrim(p_source), rights = p_rights, terms = btrim(p_terms)
    where id = p_id returning * into now_;
  with said as (
    select a.id, own.own,
      a.credit = was.credit and (was.credit <> '' or own.own) as credits,
      a.source = was.source and (was.source <> '' or own.own) as sources,
      a.rights = was.rights and (was.rights <> 'pending' or own.own) as righted,
      a.terms = was.terms as termed
    from public.studio_assets a
    cross join lateral (select a.uploaded_by in (was.owner, (select auth.uid())) as own) own
    where a.album = p_id
  )
  update public.studio_assets a set
    credit = case when s.credits then now_.credit else a.credit end,
    source = case when s.sources then now_.source else a.source end,
    rights = case when s.righted then now_.rights else a.rights end,
    terms = case when s.termed then now_.terms else a.terms end
  from said s where s.id = a.id and (
    (s.credits and a.credit <> now_.credit) or (s.sources and a.source <> now_.source)
    or (s.righted and a.rights <> now_.rights) or (s.termed and a.terms <> now_.terms));
  get diagnostics changed = row_count;
  return changed;
end $$;

create or replace function public.remove_studio_album(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  if exists (select from public.studio_assets where album = p_id) then
    raise exception 'It still holds files' using errcode = '23503';
  end if;
  delete from public.studio_albums where id = p_id;
end $$;

-- A file starts in its collection, on what the collection says. Someone adding to another's says
-- for themself whom to credit, where it is from and by what right.
drop function public.start_studio_asset(text, bigint, text, text);
create function public.start_studio_asset(p_album uuid, p_filename text, p_bytes bigint,
  p_medium text, p_title text, p_place integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  asset uuid;
begin
  perform public.studio_admits(p_album, p_medium);
  insert into public.studio_assets
      (album, place, filename, bytes, medium, title, archival, terms, credit, source, rights)
    select al.id, p_place, p_filename, p_bytes, p_medium, btrim(p_title), al.shelf = 'archives',
      al.terms, case when k.keeps then al.credit else '' end,
      case when k.keeps then al.source else '' end,
      case when k.keeps then al.rights else 'pending' end
    from public.studio_albums al, (select public.studio_keeps(p_album) as keeps) k
    where al.id = p_album
    returning id into asset;
  return asset;
end $$;

create or replace function public.finish_studio_asset(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.studio_edits(p_id) then raise insufficient_privilege; end if;
  update public.studio_assets a set mime = o.metadata->>'mimetype'
    from storage.objects o where a.id = p_id and o.bucket_id = 'studio' and o.name = p_id::text
    and a.bytes = (o.metadata->>'size')::bigint and o.metadata->>'mimetype' is not null and a.mime is null;
  if not exists (select from public.studio_assets where id = p_id and mime is not null) then
    raise exception 'File missing or incomplete';
  end if;
end $$;

drop function public.save_studio_asset(uuid, timestamptz, text, text, text, text, text, text, boolean,
  text, text, text, text[], text[], text[], text[], jsonb, text, uuid, integer, text);
create function public.save_studio_asset(p_id uuid, p_updated timestamptz, p_title text,
  p_medium text, p_kind text, p_description text, p_credit text, p_source text, p_archival boolean,
  p_origin text, p_rights text, p_terms text, p_subjects text[], p_themes text[], p_moods text[],
  p_uses text[], p_details jsonb, p_state text, p_album uuid, p_place integer default null,
  p_style text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.studio_edits(p_id) then raise insufficient_privilege; end if;
  -- Where it stays, only what it is can no longer fit; a collection since closed keeps it.
  if not exists (select from public.studio_assets a
    where a.id = p_id and a.album = p_album and a.medium = p_medium) then
    if exists (select from public.studio_assets a join public.studio_albums al on al.id = a.album
      where a.id = p_id and a.album = p_album and al.shelf = 'archives') then null;
    else perform public.studio_admits(p_album, p_medium); end if;
  end if;
  update public.studio_assets set title = btrim(p_title), medium = p_medium, kind = btrim(p_kind),
    description = btrim(p_description), credit = btrim(p_credit), source = btrim(p_source),
    archival = p_archival, origin = p_origin, rights = p_rights, terms = btrim(p_terms),
    subjects = p_subjects, themes = p_themes, moods = p_moods, uses = p_uses, details = p_details,
    state = p_state, album = p_album, place = p_place, style = btrim(p_style)
  where id = p_id and updated_at = p_updated;
  if not found then raise exception 'Studio record changed' using errcode = '40001'; end if;
end $$;

create or replace function public.remove_studio_asset(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  kept boolean := false;
begin
  if not public.studio_edits(p_id) then raise insufficient_privilege; end if;
  if exists (select from public.studio_assets where id = p_id and state = 'review') then
    raise exception 'It is live' using errcode = '55000';
  end if;
  -- The record is what a file is found by, so it stays until the file is gone.
  if to_regclass('storage.objects') is not null then
    select exists (select from storage.objects where bucket_id = 'studio' and name = p_id::text)
      into kept;
  end if;
  if kept then raise exception 'Its file is still kept' using errcode = '23503'; end if;
  delete from public.studio_assets where id = p_id;
end $$;

-- The files a page asks for, read as whoever asks. `turn` is a file's place among those of its own
-- collection, so files taken in that order come from each in turn and no large set fills a page.
-- Punctuation in what is looked for is literal.
create function public.studio_files(p_states text[], p_shelf text default null, p_query text default '',
  p_about text default '')
returns table (id uuid, album uuid, created_at timestamptz, turn bigint)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.album, a.created_at,
    row_number() over (partition by a.album order by a.place nulls last, a.created_at desc, a.id)
  from public.studio_assets a
  left join public.studio_albums al on al.id = a.album
  where a.state = any (p_states)
    and (p_shelf is null or case when p_shelf = 'archives' then a.archival else a.medium = p_shelf end)
    and (btrim(p_about) = '' or exists (
      select from unnest(a.subjects) s where lower(s) = lower(btrim(p_about))))
    and (btrim(p_query) = '' or strpos(lower(concat_ws(chr(10),
      a.title, al.title, a.style, a.filename, a.description, a.credit, a.source, a.kind, a.origin,
      array_to_string(a.subjects || a.moods || a.themes || a.uses, chr(10))
    )), lower(btrim(p_query))) > 0)
$$;

-- The same files as their collections: how many each holds here, and its first four.
drop function public.studio_fold(text[], text, text, text);
create function public.studio_fold(p_states text[], p_shelf text default null, p_query text default '',
  p_about text default '')
returns table (album uuid, pieces bigint, firsts uuid[], newest timestamptz)
language sql stable security invoker set search_path = '' as $$
  select a.album, count(*),
    (array_agg(a.id order by a.place nulls last, a.style, a.created_at, a.id))[1:4],
    max(a.created_at)
  from public.studio_files(p_states, p_shelf, p_query, p_about) f
  join public.studio_assets a on a.id = f.id
  group by a.album
$$;

-- The team's collections, the empty ones too where nothing narrows them, with who keeps each and
-- what the caller may do there. A contributor cannot read other people's profiles, so the name
-- comes from here.
create function public.studio_collections(p_states text[] default array['draft','review'],
  p_shelf text default null, p_query text default '')
returns table (id uuid, title text, shelf text, open boolean, credit text, source text, rights text,
  terms text, keeper text, mine boolean, keeps boolean, adds boolean, pieces bigint, firsts uuid[],
  newest timestamptz)
language sql stable security definer set search_path = '' as $$
  select al.id, al.title, al.shelf, al.open, al.credit, al.source, al.rights, al.terms,
    coalesce(p.display_name, ''), coalesce(al.owner = (select auth.uid()), false), k.keeps,
    k.keeps or (al.open and (select public.can_contribute('studio'))), coalesce(f.pieces, 0), coalesce(f.firsts, '{}'),
    greatest(al.created_at, f.newest)
  from public.studio_albums al
  cross join lateral (select public.studio_keeps(al.id) as keeps) k
  left join public.profiles p on p.id = al.owner
  left join public.studio_fold(p_states, null, p_query) f on f.album = al.id
  where public.has_role('contributor') and (p_shelf is null or al.shelf = p_shelf)
    and (f.pieces > 0 or (p_states @> array['draft','review']
      and (btrim(p_query) = '' or strpos(lower(al.title), lower(btrim(p_query))) > 0)))
$$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('studio_keeps','studio_edits','studio_admits','start_studio_album',
      'save_studio_album','start_studio_asset','save_studio_asset','studio_files','studio_fold',
      'studio_collections')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    if fn::text not like '%studio_admits%' then
      execute format('grant execute on function %s to authenticated', fn);
    end if;
  end loop;
end $$;
grant execute on function public.studio_files(text[], text, text, text) to anon;
grant execute on function public.studio_fold(text[], text, text, text) to anon;

do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  drop policy "Editors remove Studio files" on storage.objects;
  create policy "Editors remove Studio files" on storage.objects for delete to authenticated
    using (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a
      where a.id::text = name and a.state <> 'review' and public.studio_edits(a.id)));
end $$;
