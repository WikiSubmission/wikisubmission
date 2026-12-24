-- What a collection may also say: what it is, who took part, and where to read or see more. None of
-- it is asked for, and none of it goes to its files, whose credit is their own.
alter table public.studio_albums
  add column about text not null default '' check (length(about) <= 2000),
  add column contributors text[] not null default '{}' check (cardinality(contributors) <= 40),
  add column link text not null default ''
    check (link = '' or (length(link) <= 500 and link ~ '^https://[^\s/]+\.[^\s]+$'));
grant select (about, contributors, link) on public.studio_albums to anon;

create function public.describe_studio_album(p_id uuid, p_about text, p_contributors text[], p_link text)
  returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  if exists (select from unnest(p_contributors) c where length(btrim(c)) not between 1 and 120) then
    raise exception 'A contributor has 1 to 120 characters' using errcode = '23514';
  end if;
  update public.studio_albums set about = btrim(p_about), link = btrim(p_link),
    contributors = coalesce((select array_agg(btrim(c) order by n) from unnest(p_contributors) with ordinality as x(c, n)), '{}')
    where id = p_id;
end $$;
revoke all on function public.describe_studio_album(uuid, text, text[], text) from public, anon, authenticated;
grant execute on function public.describe_studio_album(uuid, text, text[], text) to authenticated;
