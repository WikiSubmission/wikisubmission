-- A reciter's short name, which the player and the reader's settings show where the full name
-- would crowd the row ("Abdul Basit" for Abdul Basit Abdus Samad). Empty means the full name.
alter table public.quran_reciters
  add column short_name text not null default ''
  check (char_length(short_name) <= 30);

/*
 * A recitation added or changed by a contributor: its name, the short name players show, its
 * language, place and whether readers hear it. It is published only once every verse has its file.
 */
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
begin
  if not public.has_role('contributor') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'short_name', 'language', 'position', 'published') then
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
  if (p_patch ->> 'published')::boolean then
    select coalesce(sum(files), 0) into held from public.quran_reciter_files(p_id);
    select count(*) into needed from public.quran_verses;
    if held < needed then
      raise exception 'a recitation is published once every verse has its file (% of %)', held, needed;
    end if;
  end if;
  update public.quran_reciters r set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else r.name end,
    short_name = case when p_patch ? 'short_name' then btrim(coalesce(p_patch ->> 'short_name', '')) else r.short_name end,
    language = case when p_patch ? 'language' then p_patch ->> 'language' else r.language end,
    position = case when p_patch ? 'position' then (p_patch ->> 'position')::integer else r.position end,
    published = case when p_patch ? 'published' then (p_patch ->> 'published')::boolean else r.published end
  where r.id = p_id;
end
$$;

