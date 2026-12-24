-- A recitation can be offered in Studio, a file a sura, in a collection of its own. The site joins a
-- sura's verses into that file; what it was joined from is kept beside it, so one whose verses have
-- changed since is known and made again at the same address.

-- The grant of the recitations was asked for here until a later change to this function left it out.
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
end
$function$;

create table public.quran_reciter_albums (
  reciter text primary key references public.quran_reciters (id) on delete cascade,
  album uuid not null unique references public.studio_albums (id) on delete cascade,
  -- How its files are said to have been made, in Studio's words for it.
  origin text not null check (origin in ('captured', 'generated')),
  created_at timestamptz not null default now()
);
create table public.quran_reciter_assets (
  reciter text not null references public.quran_reciter_albums (reciter) on delete cascade,
  chapter_number integer not null references public.quran_chapters (chapter_number),
  asset uuid not null unique references public.studio_assets (id) on delete cascade,
  -- The verses it was joined from, or nothing while it is being made.
  made_of text not null default '',
  -- Where it stood before it was made again, to stand there after.
  stood text not null default 'review' check (stood in ('draft', 'review', 'archived')),
  primary key (reciter, chapter_number)
);
create index quran_reciter_assets_chapter_idx on public.quran_reciter_assets (chapter_number);

alter table public.quran_reciter_albums enable row level security;
alter table public.quran_reciter_assets enable row level security;
revoke all on public.quran_reciter_albums, public.quran_reciter_assets from anon, authenticated;
grant select on public.quran_reciter_albums, public.quran_reciter_assets to authenticated;
create policy "Contributors see which recitations are in Studio" on public.quran_reciter_albums
  for select to authenticated using ((select public.has_role('contributor')));
create policy "Contributors see which suras are in Studio" on public.quran_reciter_assets
  for select to authenticated using ((select public.has_role('contributor')));

-- Each sura of a recitation: how many of its verses have a file, what those files are, and its
-- file in Studio with the verses it was made of.
create function public.quran_reciter_suras(p_reciter text)
  returns table (chapter_number integer, title text, verses integer, held integer, held_of text,
    asset uuid, state text, made_of text)
  language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.has_role('contributor') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  if to_regclass('storage.objects') is null then
    return query select c.chapter_number, c.title_english, count(v.verse_id)::integer, 0, '',
        null::uuid, null::text, null::text
      from public.quran_chapters c join public.quran_verses v using (chapter_number)
      group by c.chapter_number, c.title_english order by c.chapter_number;
    return;
  end if;
  return query execute
    'select c.chapter_number, c.title_english, f.verses, f.held, f.held_of, s.asset, a.state, s.made_of
       from public.quran_chapters c
       join (select v.chapter_number, count(*)::integer as verses, count(o.name)::integer as held,
               coalesce(md5(string_agg(o.name || coalesce(o.metadata->>''eTag'', o.updated_at::text), '','' order by v.verse_number)), '''') as held_of
             from public.quran_verses v
             left join storage.objects o on o.bucket_id = ''quran-audio''
               and o.name = $1 || ''/'' || v.chapter_number || ''-'' || v.verse_number || ''.mp3''
             group by v.chapter_number) f on f.chapter_number = c.chapter_number
       left join public.quran_reciter_assets s on s.reciter = $1 and s.chapter_number = c.chapter_number
       left join public.studio_assets a on a.id = s.asset
      order by c.chapter_number'
    using p_reciter;
end $$;

-- Starts a recitation's collection in Studio, kept by whoever starts it. It needs both grants, and
-- whose voice it is and what allows its use are said before there is anything to use.
create function public.offer_quran_reciter(p_reciter text, p_title text, p_origin text, p_credit text,
    p_source text, p_rights text, p_terms text, p_ai_label boolean)
  returns uuid language plpgsql security definer set search_path to '' as $$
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
  insert into public.studio_albums (shelf, title, credit, source, rights, terms, ai_label)
    values ('sound', btrim(p_title), btrim(p_credit), btrim(p_source), p_rights, btrim(p_terms), p_ai_label)
    returning id into made;
  insert into public.quran_reciter_albums (reciter, album, origin) values (p_reciter, made, p_origin);
  return made;
end $$;

-- Makes room for one sura's joined file and says which Studio file it is. One already there keeps its
-- id, and so its address, and is a draft until the new file is in: Storage takes a file only where
-- there is none, from whoever started it.
create function public.start_quran_reciter_sura(p_reciter text, p_chapter integer, p_bytes bigint, p_language text)
  returns uuid language plpgsql security definer set search_path to '' as $$
declare
  into_ public.quran_reciter_albums;
  file public.studio_assets;
  made uuid;
begin
  if not public.can_contribute('quran-recitations') then raise insufficient_privilege; end if;
  select * into into_ from public.quran_reciter_albums where reciter = p_reciter for update;
  if not found then raise exception 'no such collection' using errcode = 'P0002'; end if;
  if not public.studio_keeps(into_.album) then raise insufficient_privilege; end if;
  select a.* into file from public.quran_reciter_assets s join public.studio_assets a on a.id = s.asset
    where s.reciter = p_reciter and s.chapter_number = p_chapter for update of a;
  if found then
    -- One that stopped partway has said already where it stood.
    update public.quran_reciter_assets set made_of = '',
      stood = case when file.mime is null then stood else file.state end where asset = file.id;
    update public.studio_assets set state = 'draft', mime = null, bytes = p_bytes,
      uploaded_by = (select auth.uid()) where id = file.id;
    return file.id;
  end if;
  select public.start_studio_asset(into_.album, 'chapter-' || lpad(p_chapter::text, 3, '0') || '.mp3',
      p_bytes, 'sound', 'Chapter ' || p_chapter || ', ' || c.title_english, p_chapter) into made
    from public.quran_chapters c where c.chapter_number = p_chapter;
  if made is null then raise exception 'no such sura' using errcode = 'P0002'; end if;
  update public.studio_assets a set kind = 'Recitation', origin = into_.origin,
      description = 'Chapter ' || p_chapter || ' of the Quran in ' || p_language || ', recited by ' || r.name || '.',
      subjects = array[coalesce(nullif(r.short_name, ''), r.name), p_language, 'Quran'],
      uses = array['Narration']
    from public.quran_reciters r where a.id = made and r.id = p_reciter;
  insert into public.quran_reciter_assets (reciter, chapter_number, asset) values (p_reciter, p_chapter, made);
  return made;
end $$;

-- The joined file is in: it stands where it stood, live if it is new.
create function public.finish_quran_reciter_sura(p_reciter text, p_chapter integer, p_made_of text)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  file uuid;
  stood_ text;
begin
  select s.asset, s.stood into file, stood_ from public.quran_reciter_assets s
    where s.reciter = p_reciter and s.chapter_number = p_chapter;
  if file is null then raise exception 'no such file' using errcode = 'P0002'; end if;
  perform public.finish_studio_asset(file);
  update public.studio_assets set state = stood_ where id = file;
  update public.quran_reciter_assets set made_of = p_made_of where asset = file;
end $$;

-- Taking a recitation out of Studio, in two steps with its files let go of between them: what it has
-- there is taken down, and then, once Storage holds none of it, every record goes and the collection
-- with them where nothing else was put in it.
create function public.take_quran_reciter_down(p_reciter text)
  returns uuid[] language plpgsql security definer set search_path to '' as $$
declare
  into_ public.quran_reciter_albums;
  files uuid[];
begin
  if not public.can_contribute('quran-recitations') then raise insufficient_privilege; end if;
  select * into into_ from public.quran_reciter_albums where reciter = p_reciter for update;
  if not found then return '{}'; end if;
  if not public.studio_keeps(into_.album) then raise insufficient_privilege; end if;
  select coalesce(array_agg(asset), '{}') into files from public.quran_reciter_assets where reciter = p_reciter;
  update public.studio_assets set state = 'draft' where id = any(files) and state <> 'draft';
  return files;
end $$;
create function public.withdraw_quran_reciter(p_reciter text)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  into_ public.quran_reciter_albums;
  file uuid;
begin
  if not public.can_contribute('quran-recitations') then raise insufficient_privilege; end if;
  select * into into_ from public.quran_reciter_albums where reciter = p_reciter for update;
  if not found then return; end if;
  if not public.studio_keeps(into_.album) then raise insufficient_privilege; end if;
  for file in select asset from public.quran_reciter_assets where reciter = p_reciter loop
    perform public.remove_studio_asset(file);
  end loop;
  delete from public.quran_reciter_albums where reciter = p_reciter;
  if not exists (select from public.studio_assets where album = into_.album) then
    delete from public.studio_albums where id = into_.album;
  end if;
end $$;

-- A recitation added by mistake: gone only while nothing of it is heard or kept anywhere.
create function public.remove_quran_reciter(p_id text)
  returns void language plpgsql security definer set search_path to '' as $$
declare
  kept boolean := false;
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if exists (select from public.quran_reciters where id = p_id and published) then
    raise exception 'readers hear it' using errcode = '55000';
  end if;
  if to_regclass('storage.objects') is not null then
    select exists (select from storage.objects where bucket_id = 'quran-audio' and name like replace(p_id, '_', '\_') || '/%')
      into kept;
  end if;
  if kept or exists (select from public.quran_reciter_albums where reciter = p_id) then
    raise exception 'its files are still kept' using errcode = '23503';
  end if;
  delete from public.quran_reciters where id = p_id;
end $$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('quran_reciter_suras','offer_quran_reciter','start_quran_reciter_sura',
      'finish_quran_reciter_sura','take_quran_reciter_down','withdraw_quran_reciter','remove_quran_reciter')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
