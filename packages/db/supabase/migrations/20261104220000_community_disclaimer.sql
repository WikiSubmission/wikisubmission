-- Whether a community's or an online group's page carries the disclaimer that its listing is its
-- organizers' rather than WikiSubmission's. On for every listing; an admin turns it off for one
-- WikiSubmission runs or can vouch for. Kept apart from the listing's own fields, which the
-- community's keepers change, since only WikiSubmission can say it stands behind a listing.
alter table public.communities add column disclaimer boolean not null default true;
alter table public.online_communities add column disclaimer boolean not null default true;
comment on column public.communities.disclaimer is
  'Whether the community''s page says its listing is its organizers''; an admin turns it off where WikiSubmission vouches for it (set_community_disclaimer).';
comment on column public.online_communities.disclaimer is
  'Whether the group''s page says its listing is its organizers''; an admin turns it off where WikiSubmission runs or vouches for it (set_community_disclaimer).';

create function public.set_community_disclaimer(p_kind text, p_id text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'not yours to change' using errcode = '42501'; end if;
  if p_on is null then raise exception 'on or off' using errcode = '22023'; end if;
  if p_kind = 'physical' then
    update public.communities set disclaimer = p_on where id = p_id;
  elsif p_kind = 'online' then
    update public.online_communities set disclaimer = p_on where id = p_id;
  else
    raise exception 'no such kind of community' using errcode = '22023';
  end if;
  if not found then raise exception 'no such community' using errcode = 'P0002'; end if;
end;
$$;
comment on function public.set_community_disclaimer(text, text, boolean) is
  'Turns the disclaimer on a community''s or an online group''s page on or off; admins only.';
revoke execute on function public.set_community_disclaimer(text, text, boolean) from public, anon;
grant execute on function public.set_community_disclaimer(text, text, boolean) to authenticated;
