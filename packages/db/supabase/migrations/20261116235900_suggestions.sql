-- A correction is a suggested change, as the site and the app now call it: "Suggest a change" on a
-- community's page, Suggestions on the dashboard. The table, its constraints, its policy and its
-- functions take the name, and the words people are told with it. A suggestion's record and its
-- statuses (open, made, dismissed) stay as they were.

alter table public.corrections rename to suggestions;
alter index public.corrections_open rename to suggestions_open;
alter index public.corrections_profile rename to suggestions_profile;
alter index public.corrections_decided_by rename to suggestions_decided_by;
do $$
declare
  named text;
begin
  for named in
    select conname from pg_constraint
    where conrelid = 'public.suggestions'::regclass and conname like 'corrections\_%'
  loop
    execute format('alter table public.suggestions rename constraint %I to %I',
      named, 'suggestions' || substr(named, length('corrections') + 1));
  end loop;
end;
$$;
alter policy "Their own corrections, or every one for developers" on public.suggestions
  rename to "Their own suggestions, or every one for developers";
comment on table public.suggestions is 'A change someone signed in suggests to a thing the site shows (kind and subject: a community by its id), its title as it stood, open until a developer or above marks it made or dismissed with a note to them. Written only through submit_suggestion and decide_suggestion.';

drop function public.submit_correction(text, text, text);
drop function public.decide_correction(uuid, boolean, text);
drop function public.correction_list(integer);
drop function public.correction_subject(text, text);
drop function public.correction_path(text, text);
drop function public.correction_open_limit();

-- What a suggestion is about, by its title as a reader knows it, where it is one the site shows:
-- a published community by its city. Null for anything else, which is refused.
create function public.suggestion_subject(p_kind text, p_subject text) returns text
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'community' then (
      select coalesce(nullif(c.locality, ''), c.name) from public.communities c
      where c.id = p_subject and c.published
    )
  end;
$$;
revoke execute on function public.suggestion_subject(text, text) from public, anon, authenticated;

-- Where a suggestion of a kind is looked into, for the message that tells deciders.
create function public.suggestion_path(p_kind text, p_subject text) returns text
language sql immutable set search_path = '' as $$
  select '/dashboard/organization/requests#suggestions';
$$;
revoke execute on function public.suggestion_path(text, text) from public, anon, authenticated;

-- How many suggestions a person may have open at once.
create function public.suggestion_open_limit() returns integer
language sql immutable set search_path = '' as $$ select 5 $$;
revoke execute on function public.suggestion_open_limit() from public, anon, authenticated;

-- Anyone signed in suggests a change to something the site shows; deciders hear of it by what it
-- is about alone, since a push passes through Apple and Google.
create function public.submit_suggestion(p_kind text, p_subject text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_body text := left(btrim(coalesce(p_body, '')), 2000);
  v_title text;
  made uuid;
  decider uuid;
begin
  if me is null then
    raise exception 'sign in to suggest a change' using errcode = '42501';
  end if;
  v_title := public.suggestion_subject(p_kind, p_subject);
  if v_title is null then
    raise exception 'no such thing to change' using errcode = '23514';
  end if;
  if v_body = '' then
    raise exception 'say what to change' using errcode = '23514';
  end if;
  if (select count(*) from public.suggestions s where s.profile_id = me and s.status = 'open')
    >= public.suggestion_open_limit() then
    raise exception 'too many open suggestions' using errcode = '23514';
  end if;
  insert into public.suggestions (profile_id, kind, subject, title, body)
    values (me, p_kind, p_subject, v_title, v_body)
    returning id into made;
  for decider in
    select p.id from public.profiles p where public.role_rank(p.role) >= public.role_rank('developer')
  loop
    perform public.message_account(decider, 'Suggestion',
      'A suggested change to ' || v_title || ' is waiting.', public.suggestion_path(p_kind, p_subject));
  end loop;
  return made;
end;
$$;

-- A developer or above marks a suggestion made or dismissed, with a note to the person who sent
-- it, who is told the answer and never who gave it.
create function public.decide_suggestion(p_id uuid, p_made boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  fix public.suggestions;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above decides suggestions' using errcode = '42501';
  end if;
  update public.suggestions s set
    status = case when p_made then 'made' else 'dismissed' end,
    answer = v_note, decided_by = (select auth.uid()), decided_at = now()
  where s.id = p_id and s.status = 'open'
  returning s.* into fix;
  if not found then raise exception 'no open suggestion' using errcode = 'P0002'; end if;
  perform public.message_account(fix.profile_id, 'Your suggestion for ' || fix.title,
    case
      when v_note <> '' then v_note
      when p_made then 'Made. Thank you.'
      else 'Not made.'
    end,
    case when fix.kind = 'community' then '/communities/' || fix.subject end);
end;
$$;

-- Suggestions for deciders: every open one, then the latest decided, with who sent each and, for
-- the record, who decided.
create function public.suggestion_list(p_limit integer default 200)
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
  select s.id, s.profile_id, public.person_name(s.profile_id), s.kind, s.subject, s.title, s.body,
    s.status, s.answer, s.created_at, s.decided_at,
    case when s.decided_by is not null then public.person_name(s.decided_by) end
  from public.suggestions s
  where s.status = 'open' or s.id in (
    select d.id from public.suggestions d where d.status <> 'open'
    order by d.decided_at desc nulls last
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
  )
  order by s.status <> 'open', coalesce(s.decided_at, s.created_at) desc;
end;
$$;

revoke execute on function public.submit_suggestion(text, text, text) from public, anon;
revoke execute on function public.decide_suggestion(uuid, boolean, text) from public, anon;
revoke execute on function public.suggestion_list(integer) from public, anon;
grant execute on function public.submit_suggestion(text, text, text) to authenticated;
grant execute on function public.decide_suggestion(uuid, boolean, text) to authenticated;
grant execute on function public.suggestion_list(integer) to authenticated;
