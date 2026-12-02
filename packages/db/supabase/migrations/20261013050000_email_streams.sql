-- Email is its own set of streams, apart from push: announcements, on unless a member turns them
-- off, and the day's words (the verse, the reminder, or both, in one morning email), off until a
-- member turns them on. A sent email is an announcement's or a day's, once each per member. The
-- unsubscribe link turns off the stream its email came from.

alter table public.notification_emails
  drop constraint notification_emails_pkey,
  add column id uuid primary key default gen_random_uuid(),
  alter column announcement_id drop not null,
  add column day date,
  add constraint notification_emails_one_source check (num_nonnulls(announcement_id, day) = 1),
  add constraint notification_emails_announcement_once unique (announcement_id, user_id),
  add constraint notification_emails_day_once unique (day, user_id);
comment on column public.notification_emails.day is 'For the day''s words by email: the member''s own date it was for. Null for an announcement''s.';
comment on table public.notification_emails is 'One email to one member, an announcement''s or a day''s words, and how it went; its unsubscribe token''s hash. Written by the notify worker; developers read it.';
grant select (id, day) on public.notification_emails to authenticated;

/**
 * The link in an email: whoever holds its token turns off the stream that email came from (an
 * announcement's turns off announcements by email; a day's turns off the day's words by email).
 * Answers whether a token matched. Safe to repeat.
 */
create or replace function public.unsubscribe_email(token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  sent public.notification_emails;
begin
  if token is null or length(token) < 32 or length(token) > 128 then return false; end if;
  select * into sent from public.notification_emails e
  where e.unsubscribe_hash = public.notification_secret_hash(token);
  if sent.id is null then return false; end if;
  insert into public.preferences (user_id, key, value)
  select sent.user_id, k, 'false'::jsonb
  from unnest(case when sent.day is null then array['email.updates']
    else array['email.day.verse', 'email.day.reminder'] end) k
  on conflict on constraint preferences_pkey do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;

/**
 * For the composer: how many devices and inboxes an audience reaches, before each person's own
 * switches but announcements by email, which is on unless a member turned it off.
 */
create or replace function public.announcement_reach(audience jsonb) returns table (devices integer, emails integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  who text := coalesce(audience->>'who', 'everyone');
  least_role public.app_role := nullif(audience->>'role', '')::public.app_role;
  platforms text[] := array(select jsonb_array_elements_text(coalesce(audience->'platforms', '[]'::jsonb)));
  regions text[] := array(select jsonb_array_elements_text(coalesce(audience->'regions', '[]'::jsonb)));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads an audience' using errcode = '42501';
  end if;
  return query
  with reached as (
    select e.id from public.notification_endpoints e
    left join public.profiles p on p.id = e.user_id
    left join public.practice_places pl on pl.user_id = e.user_id
    where e.enabled and e.disabled_at is null
      and (who = 'everyone' or (who = 'members') = (e.user_id is not null))
      and (least_role is null or (p.role is not null and p.role >= least_role))
      and (cardinality(platforms) = 0 or (case e.kind when 'apns' then 'ios' else e.kind end) = any (platforms))
      and (cardinality(regions) = 0
        or public.time_zone_region(coalesce(pl.time_zone, e.time_zone)) = any (regions))
  ), mailed as (
    select p.id from public.profiles p
    left join public.practice_places pl on pl.user_id = p.id
    where p.email is not null and who <> 'guests'
      and not exists (
        select 1 from public.preferences pr
        where pr.user_id = p.id and pr.key = 'email.updates' and pr.value = 'false'::jsonb
      )
      and (least_role is null or p.role >= least_role)
      and (cardinality(regions) = 0 or public.time_zone_region(pl.time_zone) = any (regions))
  )
  select (select count(*)::integer from reached), (select count(*)::integer from mailed);
end;
$$;
