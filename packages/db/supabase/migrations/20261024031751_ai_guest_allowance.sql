-- What a guest has left of the day's chat. my_ai_allowance answers only an account, since only
-- the database knows who that is; a guest is known to the ai service alone, by its address's hash
-- (chatSubject in functions/ai/allowances.ts), so the service reads a guest's day through this,
-- in the same shape, from the same policy that admits a chat.
create or replace function public.ai_chat_allowance_of(p_subject text, p_user uuid default null)
  returns jsonb
  language sql
  stable
  set search_path = ''
as $$
  select jsonb_build_object(
    'messages', a.messages, 'deeper', a.deeper,
    'perMinute', a.per_minute, 'concurrent', a.concurrent,
    'messagesUsed', case when u.day = (now() at time zone 'UTC')::date then u.messages else 0 end,
    'deeperUsed', case when u.day = (now() at time zone 'UTC')::date then u.deeper else 0 end,
    'resetsAt', (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC'))
  from public.ai_chat_allowance(p_user) a
  left join public.ai_chat_usage u on u.subject = p_subject and u.user_id is not distinct from p_user;
$$;
comment on function public.ai_chat_allowance_of(text, uuid) is
  'The day''s chat allowance and what is used of it for a subject, as my_ai_allowance answers an account. The ai service''s alone.';

revoke all on function public.ai_chat_allowance_of(text, uuid) from public, anon, authenticated;
grant execute on function public.ai_chat_allowance_of(text, uuid) to service_role;
