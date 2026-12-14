-- Taking back a community's edit is one decision. The dashboard read the change log to see that
-- an edit still stood, then sent the save that undoes it as a request of its own, so another
-- contributor could publish between the two and have their change undone with the first. This
-- locks the row, compares it with what the edit left, and applies the undo in the same
-- transaction, through the same saves and links, which check who may and log the change as ever,
-- so a revert can itself be reverted. One that finds the row changed since refuses, and nothing
-- is written.

create function public.revert_community_edit(p_table text, p_key jsonb, p_expect jsonb, p_fn text, p_args jsonb)
  returns void
  language plpgsql security definer set search_path = '' as $$
declare
  now_row jsonb;
  col text;
begin
  if auth.uid() is null then raise exception 'Sign in to edit.' using errcode = '42501'; end if;
  case p_table
    when 'communities' then
      select to_jsonb(c) into now_row from public.communities c where c.id = p_key->>'id' for update;
    when 'community_meetups' then
      select to_jsonb(m) into now_row from public.community_meetups m where m.id = (p_key->>'id')::uuid for update;
    when 'contacts' then
      select to_jsonb(c) into now_row from public.contacts c where c.id = (p_key->>'id')::uuid for update;
    when 'locations' then
      select to_jsonb(l) into now_row from public.locations l where l.id = (p_key->>'id')::uuid for update;
    when 'community_contacts' then
      select to_jsonb(x) into now_row from public.community_contacts x
      where x.community_id = p_key->>'community_id' and x.contact_id = (p_key->>'contact_id')::uuid for update;
    when 'community_locations' then
      select to_jsonb(x) into now_row from public.community_locations x
      where x.community_id = p_key->>'community_id' and x.location_id = (p_key->>'location_id')::uuid for update;
    else
      raise exception 'not an edit that goes back' using errcode = '22023';
  end case;

  -- The edit still stands: each field it set holds what it set; a link it made is still there,
  -- one it took away is still gone.
  if p_fn in ('save_community', 'save_meetup', 'save_contact', 'save_location') then
    if now_row is null then raise exception 'changed since' using errcode = '40001'; end if;
    for col in select jsonb_object_keys(coalesce(p_expect, '{}')) loop
      if (now_row -> col) is distinct from (p_expect -> col) then
        raise exception 'changed since' using errcode = '40001';
      end if;
    end loop;
  elsif p_fn in ('unlink_contact', 'unlink_location') then
    if now_row is null then raise exception 'changed since' using errcode = '40001'; end if;
  elsif p_fn in ('link_contact', 'link_location') then
    if now_row is not null then raise exception 'changed since' using errcode = '40001'; end if;
  else
    raise exception 'not an edit that goes back' using errcode = '22023';
  end if;

  case p_fn
    when 'save_community' then
      perform public.save_community(p_args->>'p_id', p_args->'p_patch');
    when 'save_meetup' then
      perform public.save_meetup(p_args->>'p_community', p_args->'p_patch', (p_args->>'p_id')::uuid);
    when 'save_contact' then
      perform public.save_contact(p_args->>'p_community', p_args->'p_patch', (p_args->>'p_id')::uuid);
    when 'save_location' then
      perform public.save_location(p_args->>'p_community', p_args->'p_patch', (p_args->>'p_id')::uuid);
    when 'link_contact' then
      perform public.link_contact(p_args->>'p_community', (p_args->>'p_contact')::uuid);
    when 'unlink_contact' then
      perform public.unlink_contact(p_args->>'p_community', (p_args->>'p_contact')::uuid);
    when 'link_location' then
      perform public.link_location(p_args->>'p_community', (p_args->>'p_location')::uuid);
    when 'unlink_location' then
      perform public.unlink_location(p_args->>'p_community', (p_args->>'p_location')::uuid);
  end case;
end;
$$;
revoke all on function public.revert_community_edit(text, jsonb, jsonb, text, jsonb) from public, anon;
grant execute on function public.revert_community_edit(text, jsonb, jsonb, text, jsonb) to authenticated;
comment on function public.revert_community_edit(text, jsonb, jsonb, text, jsonb) is 'A community edit taken back in one transaction: the row locked and compared with what the edit left, then undone through its save or link; refused with 40001 when it changed since.';
