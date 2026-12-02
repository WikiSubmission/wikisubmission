-- Christian (Nontrinitarian) is no longer offered: a profile that gave it reads as Christian.
alter table public.profiles drop constraint profiles_religion_check;
update public.profiles set religion = 'christian' where religion = 'christian_nontrinitarian';
alter table public.profiles add constraint profiles_religion_check check (religion in (
  'submitter', 'muslim', 'christian', 'jewish', 'buddhist', 'hindu', 'bahai', 'sikh',
  'agnostic_atheist', 'undecided', 'other'));

-- The app's builds already in the App Store still offer the old key, so it is kept as Christian
-- rather than refused.
create or replace function public.set_religion(p_religion text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  given text := case when p_religion = 'christian_nontrinitarian' then 'christian' else p_religion end;
begin
  if auth.uid() is null then raise exception 'no such account'; end if;
  update public.profiles p set
    religion = given,
    religion_given_at = now(),
    community_id = case when given = 'submitter' then p.community_id end
  where p.id = auth.uid();
end;
$$;
