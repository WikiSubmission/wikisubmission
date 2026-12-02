-- Member sheets read only notification choices and daily AI counts. Other preferences and
-- conversation contents stay private, and these functions cannot change either.
create function public.member_notification_preferences(member uuid)
returns table (key text, value jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads member notification settings' using errcode = '42501';
  end if;
  return query select p.key, p.value from public.preferences p
    where p.user_id = member and (p.key like 'notify.%' or p.key like 'email.%');
end;
$$;

create function public.member_ai_usage(member uuid)
returns table (messages_used integer, deeper_used integer, messages_limit integer,
  deeper_limit integer, resets_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads member AI usage' using errcode = '42501';
  end if;
  return query select
    case when u.day = (now() at time zone 'UTC')::date then u.messages else 0 end,
    case when u.day = (now() at time zone 'UTC')::date then u.deeper else 0 end,
    a.messages, a.deeper,
    (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC')
  from public.ai_chat_allowance(member) a
  left join public.ai_chat_usage u on u.user_id = member
  where exists (select 1 from public.profiles p where p.id = member);
end;
$$;

revoke all on function public.member_notification_preferences(uuid) from public, anon, authenticated;
revoke all on function public.member_ai_usage(uuid) from public, anon, authenticated;
grant execute on function public.member_notification_preferences(uuid) to authenticated, service_role;
grant execute on function public.member_ai_usage(uuid) to authenticated, service_role;
