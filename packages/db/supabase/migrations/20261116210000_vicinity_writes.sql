-- A community's vicinity is set from its sheet by name, as a tag is: a name another vicinity
-- already has joins that one, a new name makes a new vicinity, and no name leaves. A vicinity
-- lives only while a community names it: the one a community leaves is removed with its last
-- community, so the list offered holds only those in use and a misspelled one is gone, address
-- and all, once it is replaced. There is no rename for that reason: a name is corrected by
-- setting the right one.

-- Sets the community's vicinity by its name; `p_id` is the id a new one takes, minted by the
-- caller from the name. Answers with the vicinity's id, or '' where the community now has none.
create function public.set_community_vicinity(p_community text, p_title text, p_id text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := left(btrim(coalesce(p_title, '')), 60);
  was text;
  now_id text := '';
begin
  if not public.can_keep_community(p_community) then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  select c.vicinity into was from public.communities c where c.id = p_community;
  if not found then raise exception 'no such community'; end if;
  if v_title <> '' then
    select v.id into now_id from public.community_vicinities v where lower(v.title) = lower(v_title)
      order by v.position, v.id limit 1;
    if now_id is null then
      insert into public.community_vicinities (id, title, position)
        values (p_id, v_title, coalesce((select max(v.position) from public.community_vicinities v), 0) + 1)
        returning id into now_id;
    end if;
  end if;
  if now_id is distinct from was then
    update public.communities c set vicinity = now_id where c.id = p_community;
    if was <> '' and not exists (select 1 from public.communities c where c.vicinity = was) then
      delete from public.community_vicinities v where v.id = was;
    end if;
  end if;
  return now_id;
end;
$$;
comment on function public.set_community_vicinity(text, text, text) is 'A community''s vicinity by name: joins the one so named, makes a new one, or leaves with no name; a vicinity no community names any more is removed. The caller keeps the community.';

revoke all on function public.set_community_vicinity(text, text, text) from public, anon;
grant execute on function public.set_community_vicinity(text, text, text) to authenticated;
