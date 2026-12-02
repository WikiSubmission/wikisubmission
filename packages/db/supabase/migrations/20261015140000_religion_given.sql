-- A religion is given without an affirmation: choosing one and saving gives it. The date kept
-- with it says when it was last given.

alter table public.profiles rename column religion_affirmed_at to religion_given_at;
comment on column public.profiles.religion_given_at is
  'When they last gave their religion; null on the rows set before the date was kept.';

drop function public.set_religion(text, boolean);

create function public.set_religion(religion text) returns void
  language plpgsql security definer
  set search_path to 'public'
  as $$
begin
  if auth.uid() is null then raise exception 'no such account'; end if;
  update public.profiles p set
    religion = set_religion.religion,
    religion_given_at = now(),
    community_id = case when set_religion.religion = 'submitter' then p.community_id end
  where p.id = auth.uid();
end;
$$;

comment on function public.set_religion(text) is 'Gives the signed-in person''s religion; leaving Submitter leaves their community.';

revoke all on function public.set_religion(text) from public, anon;
grant execute on function public.set_religion(text) to authenticated, service_role;

create or replace function public.remove_religion() returns void
  language plpgsql security definer
  set search_path to 'public'
  as $$
begin
  if auth.uid() is null then raise exception 'no such account'; end if;
  update public.profiles p set
    religion = null,
    religion_given_at = null,
    community_id = null
  where p.id = auth.uid();
end;
$$;

comment on function public.remove_religion() is 'Clears the signed-in person''s religion, the date it was given and their community.';
