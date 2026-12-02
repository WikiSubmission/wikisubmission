-- A recitation still being recorded: readers hear it while verses are added, so the reciter can
-- listen and correct as the files arrive. The player skips a verse with no file; the reciter menu
-- says In progress. Finishing it (every verse in) and clearing the flag is the contributor's call.
alter table public.quran_reciters
  add column in_progress boolean not null default false;

create or replace function public.save_quran_reciter(p_id text, p_patch jsonb, p_fresh boolean default false)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  k text;
  present boolean;
  held integer;
  needed integer;
  now_published boolean;
  now_in_progress boolean;
begin
  if not public.has_role('contributor') then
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
$$;

revoke all on function public.save_quran_reciter(text, jsonb, boolean) from public, anon;
grant execute on function public.save_quran_reciter(text, jsonb, boolean) to authenticated;
