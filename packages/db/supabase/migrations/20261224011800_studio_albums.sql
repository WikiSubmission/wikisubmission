-- A set of files that is one thing: a cover for every chapter, a photographer's walk. An album
-- stands as one card wherever its files would, and opens in the order of their numbers, with a
-- style to each run where the same things were made more than once.
create table public.studio_albums (
  id uuid primary key default public.uuid7(),
  title text not null check (length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now()
);
create unique index studio_albums_title on public.studio_albums (lower(title));

alter table public.studio_assets
  add column album uuid references public.studio_albums (id) on delete set null,
  add column place integer check (place between 1 and 9999),
  add column style text not null default '' check (length(style) <= 60);
create index studio_album on public.studio_assets (album, style, place);
grant select (album, place, style) on public.studio_assets to anon;

alter table public.studio_albums enable row level security;
revoke all on public.studio_albums from anon, authenticated;
grant select on public.studio_albums to anon, authenticated, drift_reader;
grant all on public.studio_albums to service_role;
create policy "Contributors browse Studio albums" on public.studio_albums for select to authenticated
  using ((select public.has_role('contributor')));
-- An album is as public as what is in it.
create policy "Guests browse live Studio albums" on public.studio_albums for select to anon
  using (exists (select from public.studio_assets a where a.album = studio_albums.id and a.state = 'review'));
create trigger studio_albums_record_changes after insert or delete or update on public.studio_albums
  for each row execute function public.record_content_change();
create trigger studio_albums_raise_revision after insert or delete or update on public.studio_albums
  for each row execute function public.raise_content_revision();
create trigger studio_albums_refuse_truncate before truncate on public.studio_albums
  for each statement execute function public.refuse_content_truncate();

-- An album by its name, made when no other has it.
create function public.studio_album(p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  found_id uuid;
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  insert into public.studio_albums (title) values (btrim(p_title))
    on conflict (lower(title)) do nothing returning id into found_id;
  if found_id is null then
    select id into strict found_id from public.studio_albums where lower(title) = lower(btrim(p_title));
  end if;
  return found_id;
end $$;

create function public.rename_studio_album(p_id uuid, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  update public.studio_albums set title = btrim(p_title) where id = p_id;
  if not found then raise exception 'No such album' using errcode = 'P0002'; end if;
end $$;

-- A file is saved with its album, its number there and its style.
drop function public.save_studio_asset(uuid, timestamptz, text, text, text, text, text, text, boolean,
  text, text, text, text[], text[], text[], text[], jsonb, text);
create function public.save_studio_asset(p_id uuid, p_updated timestamptz, p_title text,
  p_medium text, p_kind text, p_description text, p_credit text, p_source text, p_archival boolean,
  p_origin text, p_rights text, p_terms text, p_subjects text[], p_themes text[], p_moods text[],
  p_uses text[], p_details jsonb, p_state text, p_album uuid default null, p_place integer default null,
  p_style text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  update public.studio_assets set title = btrim(p_title), medium = p_medium, kind = btrim(p_kind),
    description = btrim(p_description), credit = btrim(p_credit), source = btrim(p_source),
    archival = p_archival, origin = p_origin, rights = p_rights, terms = btrim(p_terms),
    subjects = p_subjects, themes = p_themes, moods = p_moods, uses = p_uses, details = p_details,
    state = p_state, album = p_album, place = p_place, style = btrim(p_style)
  where id = p_id and updated_at = p_updated;
  if not found then raise exception 'Studio record changed' using errcode = '40001'; end if;
end $$;

-- What a page of Studio shows, the newest first: a file by itself, or an album folded to one row
-- with its first files. Read as whoever asks, so a guest folds only what is live; it answers with
-- ids, since a guest may not read a whole row. Punctuation in what is looked for is literal.
drop function public.search_studio_assets(text);
create function public.studio_fold(p_states text[], p_shelf text default null, p_query text default '',
  p_about text default '')
returns table (id uuid, album uuid, pieces bigint, firsts uuid[], newest timestamptz)
language sql stable security invoker set search_path = '' as $$
  with kept as (
    select a.id, a.album, a.place, a.style, a.created_at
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
  ), folded as (
    select k.album, count(*) as pieces, max(k.created_at) as newest,
      (array_agg(k.id order by k.place nulls last, k.style, k.created_at, k.id))[1:4] as firsts
    from kept k
    group by k.album, case when k.album is null then k.id end
  )
  select f.firsts[1], f.album, f.pieces, f.firsts, f.newest from folded f
$$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('studio_album','rename_studio_album','save_studio_asset','studio_fold')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
grant execute on function public.studio_fold(text[], text, text, text) to anon;
