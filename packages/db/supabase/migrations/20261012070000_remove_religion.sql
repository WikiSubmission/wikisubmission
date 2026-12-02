-- A religion given can be taken back. Removing it clears the religion and the date it was
-- affirmed, and leaves the person's community with it, since a community is a Submitter's.
create function public.remove_religion() returns void
  language plpgsql security definer
  set search_path to 'public'
  as $$
begin
  if auth.uid() is null then raise exception 'no such account'; end if;
  update public.profiles p set
    religion = null,
    religion_affirmed_at = null,
    community_id = null
  where p.id = auth.uid();
end;
$$;

comment on function public.remove_religion() is 'Clears the signed-in person''s religion, its affirmation and their community.';

revoke all on function public.remove_religion() from public;
grant execute on function public.remove_religion() to authenticated, service_role;
