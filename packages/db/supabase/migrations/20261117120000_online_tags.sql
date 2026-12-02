-- A group online carries free tags, as a gathering does, in place of the fixed fields it had:
-- what a group is about, its language or how large it is are each a tag where its keepers want
-- one said, and nothing where they do not. The member count and the language go; every
-- published group read "en" with no count when they did.

alter table public.online_communities
  add column tags text[] not null default '{}',
  add constraint online_communities_tags_ok check (public.meetup_tags_ok(tags)),
  drop column members,
  drop column language;

comment on column public.online_communities.tags is
  'Short words said of the group as pills (a language, what it reads, how large it is): at most eight, each once.';

-- The save takes `tags` as a JSON array of words and no longer knows `members` or `language`.
create or replace function public.save_online_community(p_id text, p_patch jsonb, p_fresh boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array['name', 'platform', 'url', 'description', 'community_id', 'access', 'tags'];
  k text;
  present boolean;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  if p_patch ? 'tags' and jsonb_typeof(p_patch->'tags') <> 'array' then raise exception 'the tags are an array'; end if;
  select exists (select 1 from public.online_communities o where o.id = p_id) into present;
  if present and p_fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not public.can_contribute('online-communities') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys) or k = 'published') then raise exception 'no such field: %', k; end if;
  end loop;
  if not present then
    insert into public.online_communities (id, name, platform, url)
    values (p_id, left(btrim(coalesce(p_patch->>'name', p_id)), 80), coalesce(p_patch->>'platform', 'discord'), coalesce(p_patch->>'url', 'https://'));
  end if;
  update public.online_communities o set
    name = case when p_patch ? 'name' then left(btrim(p_patch->>'name'), 80) else o.name end,
    platform = case when p_patch ? 'platform' then p_patch->>'platform' else o.platform end,
    url = case when p_patch ? 'url' then left(btrim(p_patch->>'url'), 300) else o.url end,
    description = case when p_patch ? 'description' then left(btrim(coalesce(p_patch->>'description', '')), 500) else o.description end,
    community_id = case when p_patch ? 'community_id' then nullif(p_patch->>'community_id', '') else o.community_id end,
    access = case when p_patch ? 'access' then p_patch->>'access' else o.access end,
    tags = case when p_patch ? 'tags'
      then array(select btrim(t) from jsonb_array_elements_text(p_patch->'tags') t)
      else o.tags end,
    published = case when p_patch ? 'published' then (p_patch->>'published')::boolean else o.published end
  where o.id = p_id;
end;
$$;
