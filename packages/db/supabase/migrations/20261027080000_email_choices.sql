-- An email's link at its foot opens the member's email choices, every kind, with no sign-in: the
-- token the email carries names the member, for as long as its row is kept (half a year). The
-- one-click unsubscribe a mail client posts still turns off the kind it came in alone
-- (unsubscribe_email).

-- The member's own choices of email kinds, by the key each is stored under; a kind never chosen
-- is absent and takes its default. Null when the token names no one.
create function public.email_choices(p_token text) returns jsonb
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
                     'email.day.verse', 'email.day.reminder')),
    '{}'::jsonb);
end;
$$;
comment on function public.email_choices(text) is 'The email kinds the member an email''s token names has chosen. No sign-in.';

-- Turns one kind of email on or off for the member the token names. False for a token that names
-- no one or a key that is not a kind of email.
create function public.set_email_choice(p_token text, p_key text, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  member uuid;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 128 or p_on is null then
    return false;
  end if;
  if p_key not in ('email.prayer', 'email.fasting', 'email.announcements',
                   'email.day.verse', 'email.day.reminder') then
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
comment on function public.set_email_choice(text, text, boolean) is 'Turns a kind of email on or off for the member an email''s token names. No sign-in.';

revoke all on function public.email_choices(text), public.set_email_choice(text, text, boolean)
  from public;
grant execute on function public.email_choices(text), public.set_email_choice(text, text, boolean)
  to anon, authenticated, service_role;
