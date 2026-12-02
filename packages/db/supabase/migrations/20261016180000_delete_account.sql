-- A person deletes their own account, from the site's settings or the app's. Removing the Auth
-- user removes their profile and, through the foreign keys, everything kept for them: settings,
-- bookmarks, chats, favorites, devices, the city and the AI usage. The role changes made to them
-- go too; the logs of what they did to others and to content keep the record as it was. The last
-- admin is refused, as keep_an_admin refuses their demotion, under the same lock.

create function public.delete_account() returns void
  language plpgsql security definer
  set search_path to ''
  as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account'; end if;
  if exists (
    select 1 from public.profiles
    where id = me and public.role_rank(role) >= public.role_rank('admin')
  ) then
    perform pg_advisory_xact_lock(hashtext('public.profiles.keep_an_admin'));
    if not exists (
      select 1 from public.profiles
      where public.role_rank(role) >= public.role_rank('admin') and id <> me
    ) then
      raise exception 'the last admin cannot delete their account';
    end if;
  end if;
  delete from public.role_changes where profile_id = me;
  delete from auth.users where id = me;
end;
$$;

comment on function public.delete_account() is
  'Deletes the signed-in person''s account and everything kept for them; the last admin is refused.';

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated, service_role;
