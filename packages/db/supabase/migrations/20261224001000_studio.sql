create or replace function public.contribution_kinds(p_concern text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_concern
    when 'communities' then array['area', 'community']
    when 'quran-translations' then array['language']
    when 'library' then '{}'::text[]
    when 'library-positions' then '{}'::text[]
    when 'quran-recitations' then '{}'::text[]
    when 'music' then '{}'::text[]
    when 'studio' then '{}'::text[]
    when 'online-communities' then '{}'::text[]
  end;
$$;
create or replace function public.contribution_title(p_concern text, p_scope text) returns text
language sql stable security definer set search_path = '' as $$
  with named as (
    select case p_concern
      when 'library' then 'Library'
      when 'library-positions' then 'Library positions'
      when 'quran-translations' then 'Quran translations'
      when 'quran-recitations' then 'Quran recitations'
      when 'music' then 'Music'
      when 'studio' then 'Studio'
      when 'communities' then 'Communities'
      when 'online-communities' then 'Online communities'
      else p_concern
    end as concern
  )
  select case public.contribution_scope_kind(p_concern, p_scope)
    when '' then named.concern
    when 'community' then coalesce(
      (select coalesce(nullif(c.locality, ''), c.name) from public.communities c
       where c.id = substr(p_scope, 11)),
      substr(p_scope, 11))
    when 'area' then named.concern || ', '
      || coalesce((select a.title from public.community_areas a where a.id = p_scope), p_scope)
    when 'language' then named.concern || ', ' || initcap(replace(p_scope, '_', ' '))
    else named.concern || ', ' || p_scope
  end
  from named;
$$;

-- The row reserves an immutable Storage key before the first byte arrives. Updating a
-- description never replaces the underlying file. Archived records can be reopened.
create table public.studio_assets (
  id uuid primary key default public.uuid7(),
  uploaded_by uuid not null default auth.uid(),
  filename text not null check (length(btrim(filename)) between 1 and 255),
  bytes bigint not null check (bytes between 1 and 4294967296),
  mime text,
  title text not null check (length(btrim(title)) between 1 and 200),
  medium text not null check (medium in ('footage','photo','graphic','music','sound','template')),
  kind text not null default '',
  description text not null default '',
  credit text not null default '',
  source text not null default '',
  archival boolean not null default false,
  origin text not null default '' check (origin in ('','captured','drawn','composed','generated','mixed','unknown')),
  rights text not null default 'pending' check (rights in ('pending','reference','original','permission','licensed','public_domain')),
  terms text not null default '',
  subjects text[] not null default '{}',
  themes text[] not null default '{}',
  moods text[] not null default '{}',
  uses text[] not null default '{}',
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 8192),
  state text not null default 'draft' check (state in ('draft','review','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint studio_review check (state <> 'review' or (
    mime is not null and btrim(kind) <> '' and btrim(description) <> '' and btrim(source) <> ''
    and btrim(credit) <> '' and origin <> '' and rights <> 'pending' and btrim(terms) <> ''
    and btrim(array_to_string(subjects, '')) <> ''))
);
create index studio_recent on public.studio_assets (updated_at desc, id);
alter table public.studio_assets enable row level security;
revoke all on public.studio_assets from anon, authenticated;
grant select on public.studio_assets to authenticated, drift_reader;
grant all on public.studio_assets to service_role;
create policy "Contributors browse Studio" on public.studio_assets for select to authenticated
  using ((select public.has_role('contributor')));
create trigger studio_assets_record_changes after insert or delete or update on public.studio_assets
  for each row execute function public.record_content_change();
create trigger studio_assets_raise_revision after insert or delete or update on public.studio_assets
  for each row execute function public.raise_content_revision();
create trigger studio_assets_refuse_truncate before truncate on public.studio_assets
  for each statement execute function public.refuse_content_truncate();
create trigger studio_assets_touch before update on public.studio_assets
  for each row execute function public.touch_updated_at();

do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('studio','studio',false,4294967296,array[
    'video/mp4','video/quicktime','video/webm','image/jpeg','image/png','image/webp','image/avif',
    'audio/mpeg','audio/mp4','audio/wav','audio/flac','audio/ogg','application/zip','application/pdf']);
  create policy "Contributors read Studio files" on storage.objects for select to authenticated
    using (bucket_id = 'studio' and (select public.has_role('contributor')));
  create policy "Editors upload Studio files" on storage.objects for insert to authenticated
    with check (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a where a.id::text = name
        and a.uploaded_by = (select auth.uid()) and a.mime is null and a.state = 'draft'));
end $$;

create function public.start_studio_asset(p_filename text, p_bytes bigint, p_medium text, p_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  asset uuid;
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  insert into public.studio_assets (filename, bytes, medium, title)
    values (p_filename, p_bytes, p_medium, btrim(p_title)) returning id into asset;
  return asset;
end $$;

-- Finalization is safe to retry if Storage finished while the browser was offline.
create function public.finish_studio_asset(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  update public.studio_assets a set mime = o.metadata->>'mimetype'
    from storage.objects o where a.id = p_id and o.bucket_id = 'studio' and o.name = p_id::text
    and a.bytes = (o.metadata->>'size')::bigint and o.metadata->>'mimetype' is not null and a.mime is null;
  if not exists (select from public.studio_assets where id = p_id and mime is not null) then
    raise exception 'File missing or incomplete';
  end if;
end $$;

create function public.save_studio_asset(p_id uuid, p_updated timestamptz, p_title text,
  p_medium text, p_kind text, p_description text, p_credit text, p_source text, p_archival boolean,
  p_origin text, p_rights text, p_terms text, p_subjects text[], p_themes text[], p_moods text[],
  p_uses text[], p_details jsonb, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  update public.studio_assets set title = btrim(p_title), medium = p_medium, kind = btrim(p_kind),
    description = btrim(p_description), credit = btrim(p_credit), source = btrim(p_source),
    archival = p_archival, origin = p_origin, rights = p_rights, terms = btrim(p_terms),
    subjects = p_subjects, themes = p_themes, moods = p_moods, uses = p_uses, details = p_details,
    state = p_state
  where id = p_id and updated_at = p_updated;
  if not found then raise exception 'Studio record changed' using errcode = '40001'; end if;
end $$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('start_studio_asset','finish_studio_asset','save_studio_asset')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
