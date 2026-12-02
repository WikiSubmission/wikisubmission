-- Prayer times and fasting by email too, off until a member turns them on: the same deliveries a
-- device takes, each emailed once, under one subject a kind so a mail client threads them. A sent
-- email is an announcement's, a day's words, or a planned delivery's (its key, as
-- `prayer.noon:2026-10-13`). The unsubscribe link turns off the stream it came from.

alter table public.notification_emails
  add column key text check (key ~ '^[a-z]+(\.[a-z]+)?:\d{4}-\d{2}-\d{2}$'),
  drop constraint notification_emails_one_source,
  add constraint notification_emails_one_source check (num_nonnulls(announcement_id, day, key) = 1),
  add constraint notification_emails_key_once unique (key, user_id);
comment on column public.notification_emails.key is 'For a prayer''s or a fast''s email: the planned delivery''s key. Null for an announcement''s or a day''s.';
grant select (key) on public.notification_emails to authenticated;

/**
 * The link in an email: whoever holds its token turns off the stream that email came from
 * (announcements, the day's words, prayer times or fasting by email). Answers whether a token
 * matched. Safe to repeat.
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
  from unnest(case
    when sent.announcement_id is not null then array['email.updates']
    when sent.day is not null then array['email.day.verse', 'email.day.reminder']
    when sent.key like 'prayer.%' then array['email.prayer']
    else array['email.fasting'] end) k
  on conflict on constraint preferences_pkey do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;
