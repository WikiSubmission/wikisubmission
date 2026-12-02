-- A hosting request (submission-library.md, Hosted recordings): a contributor asks from the
-- dashboard that a recording the Library only links to be hosted here, which only the media run
-- on a laptop can do. The ask is kept in the work's meta as the moment it was made; the run
-- hosts the requested recordings first and clears the mark in the SQL it leaves.

create or replace function public.request_library_hosting(p_work uuid, p_revision integer)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may ask for hosting'; end if;
  perform public.library_touch(p_work, p_revision);
  update public.library_works
    set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('host_requested', now())
    where id = p_work;
end $$;
comment on function public.request_library_hosting(uuid, integer) is 'A contributor asks that a linked recording be hosted here; the media run takes it first.';
revoke all on function public.request_library_hosting(uuid, integer) from public;
grant execute on function public.request_library_hosting(uuid, integer) to authenticated, service_role;
