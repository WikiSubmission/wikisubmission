-- A community answers at more than one id. Its id is its key and its address under
-- /communities; the others (`aliases`) are addresses that open the same community: the ids it
-- had before a change, kept so a link made to the old address goes on working, and any added by
-- hand. A change of id had left the old address naming nothing (rsa for Riyadh could not be put
-- right without breaking the links already shared).
alter table public.communities add column aliases text[] not null default '{}';

comment on column public.communities.aliases is
  'The other ids its address answers to: its former ids, kept so old links work, and any added by hand. No id or alias of another community.';

-- An alias has the shape of an id and is none of the site's own pages; no community holds an id
-- twice, as its own or as another's, whichever way it is written (a save, a change of id, Studio).
create function public.community_ids_distinct() returns trigger
language plpgsql set search_path = '' as $$
declare
  a text;
  self text := case when tg_op = 'UPDATE' then old.id end;
begin
  foreach a in array new.aliases loop
    if a is null or a !~ '^[a-z][a-z0-9]{0,31}$' or a = any (array['online', 'sitemap', 'areas']) then
      raise exception 'not an id a community may have: %', coalesce(a, 'null') using errcode = '23514';
    end if;
  end loop;
  if cardinality(new.aliases) > 12 then
    raise exception 'at most twelve other ids' using errcode = '23514';
  end if;
  if new.id = any (new.aliases)
    or cardinality(new.aliases) <> (select count(distinct x) from unnest(new.aliases) x) then
    raise exception 'an id is held once' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.communities c
    where c.id is distinct from self
      and (c.id = any (new.aliases) or new.id = any (c.aliases) or c.aliases && new.aliases)
  ) then
    raise exception 'that id is taken' using errcode = '23505';
  end if;
  return new;
end;
$$;

revoke all on function public.community_ids_distinct() from public, anon, authenticated;

create trigger communities_ids_distinct before insert or update of id, aliases on public.communities
  for each row execute function public.community_ids_distinct();

-- A change of id keeps the old one as an alias, so its address goes on opening the community;
-- an alias of its own made the id changes places with it.
create or replace function public.change_community_id(p_id text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  audit text := coalesce(current_setting('ws.audit', true), '');
begin
  if not public.has_role('developer') then
    raise exception 'only a developer changes an id' using errcode = '42501';
  end if;
  if p_new is null or p_new = p_id then raise exception 'a different id'; end if;
  if exists (
    select 1 from public.communities c
    where c.id = p_new or (c.id <> p_id and p_new = any (c.aliases))
  ) then
    raise exception 'that id is taken' using errcode = '23505';
  end if;

  perform set_config('ws.audit', 'off', true);
  update public.communities c
    set id = p_new, aliases = array_append(array_remove(c.aliases, p_new), p_id)
    where c.id = p_id;
  if not found then
    perform set_config('ws.audit', audit, true);
    raise exception 'no such community';
  end if;
  update public.contribution_grants g set scope = 'community:' || p_new
    where g.concern = 'communities' and g.scope = 'community:' || p_id;
  update public.contribution_requests r set scope = 'community:' || p_new
    where r.concern = 'communities' and r.scope = 'community:' || p_id;
  update public.contribution_events e set scope = 'community:' || p_new
    where e.concern = 'communities' and e.scope = 'community:' || p_id;
  perform set_config('ws.audit', audit, true);

  update public.content_changes ch set row_key = jsonb_set(ch.row_key, '{id}', to_jsonb(p_new))
    where ch.table_name = 'communities' and ch.row_key ->> 'id' = p_id;
  update public.content_changes ch set row_key = jsonb_set(ch.row_key, '{community_id}', to_jsonb(p_new))
    where ch.table_name in ('community_contacts', 'community_locations') and ch.row_key ->> 'community_id' = p_id;
  update public.content_changes ch set old_value = jsonb_set(ch.old_value, '{community_id}', to_jsonb(p_new))
    where ch.table_name in ('community_contacts', 'community_locations', 'community_meetups', 'online_communities')
      and jsonb_typeof(ch.old_value) = 'object' and ch.old_value ->> 'community_id' = p_id;
  update public.content_changes ch set new_value = jsonb_set(ch.new_value, '{community_id}', to_jsonb(p_new))
    where ch.table_name in ('community_contacts', 'community_locations', 'community_meetups', 'online_communities')
      and jsonb_typeof(ch.new_value) = 'object' and ch.new_value ->> 'community_id' = p_id;
  insert into public.content_changes
    (table_name, row_key, operation, column_name, old_value, new_value, actor, actor_label, actor_role)
  values ('communities', jsonb_build_object('id', p_new), 'update', 'id', to_jsonb(p_id), to_jsonb(p_new),
    (select auth.uid()), nullif(current_setting('ws.actor', true), ''),
    coalesce(nullif(current_setting('role', true), 'none'), session_user));
end;
$$;
comment on function public.change_community_id(text, text) is 'Changes a community''s id, which everything naming it follows: its meetups, links, groups, members, edit access and history. A developer''s alone; the old id stays as an alias, so its address goes on opening the community.';

-- The other ids a community answers to, set whole: one added, or one taken off. A developer's
-- alone, as a change of id is, since each is an address. Logged as any edit of the row is.
create function public.set_community_aliases(p_id text, p_aliases text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer changes an id' using errcode = '42501';
  end if;
  update public.communities c set aliases = coalesce(p_aliases, '{}') where c.id = p_id;
  if not found then raise exception 'no such community'; end if;
end;
$$;
comment on function public.set_community_aliases(text, text[]) is 'Sets the other ids a community''s address answers to. A developer''s alone.';

revoke all on function public.set_community_aliases(text, text[]) from public, anon;
grant execute on function public.set_community_aliases(text, text[]) to authenticated;
