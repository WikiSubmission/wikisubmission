-- A correction: anyone signed in tells us what is wrong or missing about something the site shows,
-- without taking on its upkeep, and someone who keeps it makes the fix. One table for every kind of
-- thing (`kind`, today a community; a verse, a work or a reciter later), each named by the id it
-- has (`subject`) and, as it stood when the correction came, by its title, so the record reads
-- whatever became of it. Developers and above hear of each one on the account stream and mark it
-- made or dismissed, with a note the person who sent it is told; who decided is never said to them.

create table public.corrections (
  id uuid primary key default public.uuid7(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('community')),
  subject text not null check (length(subject) between 1 and 80 and subject !~ '[[:cntrl:]]'),
  title text not null default '' check (length(title) <= 120),
  body text not null check (length(btrim(body)) between 1 and 2000),
  status text not null default 'open' check (status in ('open', 'made', 'dismissed')),
  answer text not null default '' check (length(answer) <= 500),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.corrections is 'What someone signed in says is wrong or missing about a thing the site shows (kind and subject: a community by its id), its title as it stood, open until a developer or above marks it made or dismissed with a note to them. Written only through submit_correction and decide_correction.';
create index corrections_open on public.corrections (status, created_at desc);
create index corrections_profile on public.corrections (profile_id, created_at desc);
create index corrections_decided_by on public.corrections (decided_by);
alter table public.corrections enable row level security;
create policy "Their own corrections, or every one for developers" on public.corrections
  for select to authenticated using (profile_id = (select auth.uid()) or (select public.has_role('developer')));
grant select on public.corrections to authenticated;

-- What a correction is about, by its title as a reader knows it, where it is one the site shows:
-- a published community by its city. Null for anything else, which is refused.
create function public.correction_subject(p_kind text, p_subject text) returns text
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'community' then (
      select coalesce(nullif(c.locality, ''), c.name) from public.communities c
      where c.id = p_subject and c.published
    )
  end;
$$;
revoke execute on function public.correction_subject(text, text) from public, anon, authenticated;

-- Where a correction of a kind is looked into, for the message that tells deciders.
create function public.correction_path(p_kind text, p_subject text) returns text
language sql immutable set search_path = '' as $$
  select '/dashboard/organization/requests#corrections';
$$;
revoke execute on function public.correction_path(text, text) from public, anon, authenticated;

-- How many corrections a person may have open at once.
create function public.correction_open_limit() returns integer
language sql immutable set search_path = '' as $$ select 5 $$;
revoke execute on function public.correction_open_limit() from public, anon, authenticated;

-- Anyone signed in sends a correction of something the site shows; deciders hear of it by what it
-- is about alone, since a push passes through Apple and Google.
create function public.submit_correction(p_kind text, p_subject text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_body text := left(btrim(coalesce(p_body, '')), 2000);
  v_title text;
  made uuid;
  decider uuid;
begin
  if me is null then
    raise exception 'sign in to send a correction' using errcode = '42501';
  end if;
  v_title := public.correction_subject(p_kind, p_subject);
  if v_title is null then
    raise exception 'no such thing to correct' using errcode = '23514';
  end if;
  if v_body = '' then
    raise exception 'say what needs correcting' using errcode = '23514';
  end if;
  if (select count(*) from public.corrections c where c.profile_id = me and c.status = 'open')
    >= public.correction_open_limit() then
    raise exception 'too many open corrections' using errcode = '23514';
  end if;
  insert into public.corrections (profile_id, kind, subject, title, body)
    values (me, p_kind, p_subject, v_title, v_body)
    returning id into made;
  for decider in
    select p.id from public.profiles p where public.role_rank(p.role) >= public.role_rank('developer')
  loop
    perform public.message_account(decider, 'Correction',
      'A correction to ' || v_title || ' is waiting.', public.correction_path(p_kind, p_subject));
  end loop;
  return made;
end;
$$;

-- A developer or above marks a correction made or dismissed, with a note to the person who sent
-- it, who is told the answer and never who gave it.
create function public.decide_correction(p_id uuid, p_made boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  fix public.corrections;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above decides corrections' using errcode = '42501';
  end if;
  update public.corrections c set
    status = case when p_made then 'made' else 'dismissed' end,
    answer = v_note, decided_by = (select auth.uid()), decided_at = now()
  where c.id = p_id and c.status = 'open'
  returning c.* into fix;
  if not found then raise exception 'no open correction' using errcode = 'P0002'; end if;
  perform public.message_account(fix.profile_id, 'Your correction to ' || fix.title,
    case
      when v_note <> '' then v_note
      when p_made then 'Made. Thank you.'
      else 'Not made.'
    end,
    case when fix.kind = 'community' then '/communities/' || fix.subject end);
end;
$$;

-- Corrections for deciders: every open one, then the latest decided, with who sent each and, for
-- the record, who decided.
create function public.correction_list(p_limit integer default 200)
returns table (
  id uuid, profile_id uuid, person text, kind text, subject text, title text, body text,
  status text, answer text, created_at timestamptz, decided_at timestamptz, decided_by text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select c.id, c.profile_id, public.person_name(c.profile_id), c.kind, c.subject, c.title, c.body,
    c.status, c.answer, c.created_at, c.decided_at,
    case when c.decided_by is not null then public.person_name(c.decided_by) end
  from public.corrections c
  where c.status = 'open' or c.id in (
    select d.id from public.corrections d where d.status <> 'open'
    order by d.decided_at desc nulls last
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
  )
  order by c.status <> 'open', coalesce(c.decided_at, c.created_at) desc;
end;
$$;

revoke execute on function public.submit_correction(text, text, text) from public, anon;
revoke execute on function public.decide_correction(uuid, boolean, text) from public, anon;
revoke execute on function public.correction_list(integer) from public, anon;
grant execute on function public.submit_correction(text, text, text) to authenticated;
grant execute on function public.decide_correction(uuid, boolean, text) to authenticated;
grant execute on function public.correction_list(integer) to authenticated;
