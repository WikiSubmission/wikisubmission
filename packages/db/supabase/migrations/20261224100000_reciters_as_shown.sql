-- How readers are shown the reciters: the picture each is known by, the one heard until a reader
-- chooses, and the order they stand in, which is one order for all of them. The site and the apps
-- group it by language as each first comes, so it orders the languages as well.
alter table public.quran_reciters
  add column picture_path text not null default '' check (length(picture_path) <= 300),
  add column is_default boolean not null default false;
create unique index quran_reciters_one_default on public.quran_reciters (is_default) where is_default;

-- A collection in Studio may be in a language, and may have a picture of its own.
alter table public.studio_albums
  add column language text not null default '' check (length(language) <= 40),
  add column picture_path text not null default '' check (length(picture_path) <= 300);
grant select (language, picture_path) on public.studio_albums to anon;

CREATE OR REPLACE FUNCTION public.save_quran_reciter(p_id text, p_patch jsonb, p_fresh boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  k text;
  present boolean;
  held integer;
  needed integer;
  now_published boolean;
  now_in_progress boolean;
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'short_name', 'language', 'position', 'published', 'in_progress') then
      raise exception 'no such field: %', k;
    end if;
  end loop;
  select exists (select 1 from public.quran_reciters r where r.id = p_id) into present;
  if present and p_fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not present then
    if not p_fresh then raise exception 'no such recitation' using errcode = 'P0002'; end if;
    insert into public.quran_reciters (id, name, language)
    values (p_id, btrim(p_patch ->> 'name'), coalesce(p_patch ->> 'language', 'arabic'));
  end if;
  select
    case when p_patch ? 'published' then (p_patch ->> 'published')::boolean else r.published end,
    case when p_patch ? 'in_progress' then (p_patch ->> 'in_progress')::boolean else r.in_progress end
    into now_published, now_in_progress
    from public.quran_reciters r where r.id = p_id;
  if not now_published and exists (select 1 from public.quran_reciters r where r.id = p_id and r.is_default) then
    raise exception 'readers start with this recitation';
  end if;
  -- Live needs every verse, or at least one while the recitation is in progress.
  if now_published and (p_patch ? 'published' or p_patch ? 'in_progress') then
    select coalesce(sum(files), 0) into held from public.quran_reciter_files(p_id);
    select count(*) into needed from public.quran_verses;
    if now_in_progress and held < 1 then
      raise exception 'a recitation is live once it has a file';
    elsif not now_in_progress and held < needed then
      raise exception 'a recitation is published once every verse has its file (% of %)', held, needed;
    end if;
  end if;
  update public.quran_reciters r set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else r.name end,
    short_name = case when p_patch ? 'short_name' then btrim(coalesce(p_patch ->> 'short_name', '')) else r.short_name end,
    language = case when p_patch ? 'language' then p_patch ->> 'language' else r.language end,
    position = case when p_patch ? 'position' then (p_patch ->> 'position')::integer else r.position end,
    published = now_published,
    in_progress = now_in_progress
  where r.id = p_id;
  -- Its collection in Studio is marked with the language too.
  if p_patch ? 'language' then
    update public.studio_albums al set language = p_patch ->> 'language'
      from public.quran_reciter_albums s where s.reciter = p_id and al.id = s.album;
  end if;
end
$function$;

CREATE OR REPLACE FUNCTION public.offer_quran_reciter(p_reciter text, p_title text, p_origin text, p_credit text, p_source text, p_rights text, p_terms text, p_ai_label boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  insert into public.studio_albums (shelf, title, credit, source, rights, terms, ai_label, language, picture_path)
    select 'sound', btrim(p_title), btrim(p_credit), btrim(p_source), p_rights, btrim(p_terms),
      p_ai_label, r.language, r.picture_path
    from public.quran_reciters r where r.id = p_reciter
    returning id into made;
  insert into public.quran_reciter_albums (reciter, album, origin) values (p_reciter, made, p_origin);
  return made;
end $function$;

-- The recitation a reader hears until they choose one. It is one they can hear.
create function public.set_default_quran_reciter(p_id text)
  returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if not exists (select from public.quran_reciters where id = p_id and published) then
    raise exception 'readers do not hear it' using errcode = '55000';
  end if;
  update public.quran_reciters set is_default = false where is_default and id <> p_id;
  update public.quran_reciters set is_default = true where id = p_id and not is_default;
end $$;

-- Every reciter in the order they are offered, named whole so two people at once never leave a gap.
create function public.order_quran_reciters(p_ids text[])
  returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if (select array_agg(id order by id) from unnest(p_ids) id)
    is distinct from (select array_agg(id order by id) from public.quran_reciters) then
    raise exception 'the reciters have changed' using errcode = '40001';
  end if;
  update public.quran_reciters r set position = o.at
    from unnest(p_ids) with ordinality o (id, at) where r.id = o.id and r.position <> o.at;
end $$;

-- A reciter's picture, which their collection in Studio takes too; an empty path takes it away.
create function public.set_quran_reciter_picture(p_id text, p_path text)
  returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_path <> '' and p_path not like p_id || '/%' then raise exception 'no such picture'; end if;
  update public.quran_reciters set picture_path = p_path where id = p_id;
  if not found then raise exception 'no such recitation' using errcode = 'P0002'; end if;
  update public.studio_albums al set picture_path = p_path
    from public.quran_reciter_albums s where s.reciter = p_id and al.id = s.album;
end $$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('set_default_quran_reciter','order_quran_reciters','set_quran_reciter_picture')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;

do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('quran-reciters', 'quran-reciters', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  create policy "Contributors read reciters' pictures" on storage.objects for select to authenticated
    using (bucket_id = 'quran-reciters' and (select public.has_role('contributor')));
  create policy "Contributors add reciters' pictures" on storage.objects for insert to authenticated
    with check (bucket_id = 'quran-reciters' and (select public.can_contribute('quran-recitations')));
  create policy "Contributors remove reciters' pictures" on storage.objects for delete to authenticated
    using (bucket_id = 'quran-reciters' and (select public.can_contribute('quran-recitations')));
end $$;
