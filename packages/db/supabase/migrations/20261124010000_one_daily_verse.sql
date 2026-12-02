-- The Daily reminder is folded into the Daily verse, a verse being a reminder itself: no planned
-- delivery names `day.reminder`, and `email.day.reminder` is no kind of email. The switches kept
-- for it, and what was planned or sent on it, are runtime data and go with it.
delete from public.notification_deliveries where stream = 'day.reminder';
delete from public.preferences where key in ('notify.day.reminder', 'email.day.reminder');
update public.notification_devices set settings = settings - 'notify.day.reminder'
where settings ? 'notify.day.reminder';

alter table public.notification_deliveries drop constraint notification_deliveries_stream_check;
alter table public.notification_deliveries add constraint notification_deliveries_stream_check check (
  case when test then stream ~ '^[a-z]+(\.[a-z]+)*$' and length(stream) <= 40
  else stream in ('prayer.dawn', 'sunrise', 'prayer.noon', 'prayer.afternoon', 'prayer.sunset',
    'prayer.night', 'fasting.month', 'fasting.begin', 'fasting.break', 'fasting.destiny',
    'day.verse', 'day.challenge', 'announcements', 'account') end
);

create or replace function public.email_choices(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  member uuid;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 128 then return null; end if;
  select e.user_id into member from public.notification_emails e
  where e.unsubscribe_hash = public.notification_secret_hash(p_token);
  if member is null then return null; end if;
  return coalesce(
    (select jsonb_object_agg(p.key, p.value) from public.preferences p
     where p.user_id = member
       and p.key in ('email.prayer', 'email.fasting', 'email.announcements',
                     'email.day.verse', 'email.account')),
    '{}'::jsonb);
end;
$$;

create or replace function public.set_email_choice(p_token text, p_key text, p_on boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  member uuid;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 128 or p_on is null then
    return false;
  end if;
  if p_key not in ('email.prayer', 'email.fasting', 'email.announcements',
                   'email.day.verse', 'email.account') then
    return false;
  end if;
  select e.user_id into member from public.notification_emails e
  where e.unsubscribe_hash = public.notification_secret_hash(p_token);
  if member is null then return false; end if;
  insert into public.preferences (user_id, key, value)
  values (member, p_key, to_jsonb(p_on))
  on conflict on constraint preferences_pkey do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;

create or replace function public.unsubscribe_email(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  sent public.notification_emails;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 128 then return false; end if;
  select * into sent from public.notification_emails e
  where e.unsubscribe_hash = public.notification_secret_hash(p_token);
  if sent.id is null then return false; end if;
  insert into public.preferences (user_id, key, value)
  select sent.user_id, k, 'false'::jsonb
  from unnest(case
    when sent.message_id is not null then array['email.account']
    when sent.announcement_id is not null then array['email.announcements']
    when sent.day is not null then array['email.day.verse']
    when sent.key like 'prayer.%' then array['email.prayer']
    else array['email.fasting'] end) k
  on conflict on constraint preferences_pkey do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;
