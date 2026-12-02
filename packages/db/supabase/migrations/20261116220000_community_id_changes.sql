-- A community's id, its key and its address under /communities, can be changed: one minted
-- badly from its name (mv for Melbourne) had no way to be put right. Everything that names the
-- community follows it: its meetups, its links to places and people, its groups online, the
-- members who chose it, the edit access granted for it, and its own history in the change log.
-- The old address then names nothing; nothing redirects from it.

-- The rows that point at a community follow a change of its id.
alter table public.community_contacts
  drop constraint community_contacts_community_id_fkey,
  add constraint community_contacts_community_id_fkey foreign key (community_id)
    references public.communities (id) on update cascade on delete cascade;
alter table public.community_locations
  drop constraint community_locations_community_id_fkey,
  add constraint community_locations_community_id_fkey foreign key (community_id)
    references public.communities (id) on update cascade on delete cascade;
alter table public.community_meetups
  drop constraint community_meetups_community_id_fkey,
  add constraint community_meetups_community_id_fkey foreign key (community_id)
    references public.communities (id) on update cascade on delete cascade;
alter table public.online_communities
  drop constraint online_communities_community_id_fkey,
  add constraint online_communities_community_id_fkey foreign key (community_id)
    references public.communities (id) on update cascade on delete set null;
alter table public.profiles
  drop constraint profiles_community_id_fkey,
  add constraint profiles_community_id_fkey foreign key (community_id)
    references public.communities (id) on update cascade on delete set null;

-- Changes a community's id, a developer's alone as removing one is, since it moves its address.
-- The rows that follow are not each logged as an edit; the change is logged once, as the id's,
-- and the log's earlier entries are moved to the new id so the community keeps its history.
create function public.change_community_id(p_id text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  audit text := coalesce(current_setting('ws.audit', true), '');
begin
  if not public.has_role('developer') then
    raise exception 'only a developer changes an id' using errcode = '42501';
  end if;
  if p_new is null or p_new = p_id then raise exception 'a different id'; end if;
  if exists (select 1 from public.communities c where c.id = p_new) then
    raise exception 'that id is taken' using errcode = '23505';
  end if;

  perform set_config('ws.audit', 'off', true);
  update public.communities c set id = p_new where c.id = p_id;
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
comment on function public.change_community_id(text, text) is 'Changes a community''s id, which everything naming it follows: its meetups, links, groups, members, edit access and history. A developer''s alone; the old address then names nothing.';

revoke all on function public.change_community_id(text, text) from public, anon;
grant execute on function public.change_community_id(text, text) to authenticated;
