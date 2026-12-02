-- A chat is admitted in one call (docs/Audits/2026-10-19-ai-speed-cost-audit.md, finding 2). The
-- service had asked reserve_ai_chat for the reader's allowance and the answering lease, then
-- take_ai_service_allowance for one of the day's answers, one after the other before every chat;
-- and on a refund, finish_ai_chat and return_ai_service_allowance. reserve_ai_chat now takes the
-- service's answer with the reader's, and finish_ai_chat gives both back on a refund.
--
-- The signatures stay, so the service deployed before this keeps working until the new one is
-- out: it asks for the day's answer again and gives it back again, which counts one chat twice
-- for those minutes and nothing worse.

-- Admits a chat: the reader's day, deeper answers and burst, one answer at a time (the 150-second
-- lease), and one of the service's answers for the day. A refusal takes nothing: a reader refused
-- for the service's day keeps their own, and the service's is taken only once the reader is
-- admitted. The reader's row is locked before the service's, as nothing locks them the other way.
create or replace function public.reserve_ai_chat(
  p_subject text,
  p_user uuid default null,
  p_deep boolean default false,
  p_request uuid default gen_random_uuid()
) returns jsonb
  language plpgsql
  set search_path = ''
as $$
declare
  t timestamptz := clock_timestamp();
  d date := (t at time zone 'UTC')::date;
  reset_at timestamptz := ((d + 1)::timestamp at time zone 'UTC');
  a record;
  u public.ai_chat_usage;
  reason text;
  wait_seconds integer;
  answered integer;
  answer_limit integer;
begin
  select * into a from public.ai_chat_allowance(p_user);
  insert into public.ai_chat_usage(subject, user_id, day, burst_tokens, burst_at)
    values(p_subject, p_user, d, a.per_minute, t) on conflict(subject) do nothing;
  select * into u from public.ai_chat_usage where subject = p_subject for update;
  if u.user_id is distinct from p_user then raise exception 'caller does not match'; end if;
  if u.active_until > t then
    reason := 'busy';
    wait_seconds := least(2, greatest(1, ceil(extract(epoch from u.active_until - t))::integer));
  else
    if u.day <> d then u.messages := 0; u.deeper := 0; end if;
    u.burst_tokens := least(a.per_minute, u.burst_tokens + greatest(0, extract(epoch from t - u.burst_at)) * a.per_minute / 60);
    if u.messages >= a.messages then
      reason := case when p_user is null then 'guest_daily' else 'member_daily' end;
    elsif p_deep and u.deeper >= a.deeper then reason := 'deep_daily';
    elsif u.burst_tokens < 1 then
      reason := 'burst';
      wait_seconds := greatest(1, ceil((1 - u.burst_tokens) * 60 / a.per_minute)::integer);
    end if;
  end if;
  if reason is null then
    insert into public.ai_service_usage(day) values(d) on conflict do nothing;
    select answers into answered from public.ai_service_usage where day = d for update;
    select service_answers into answer_limit from public.ai_limit_settings();
    if answered >= answer_limit then
      reason := 'service_daily';
    else
      update public.ai_service_usage set answers = answers + 1 where day = d;
    end if;
  end if;
  if reason is not null then
    return jsonb_build_object('allowed', false, 'reason', reason,
      'retryAfter', coalesce(wait_seconds, ceil(extract(epoch from reset_at - t))::integer),
      'resetsAt', case when reason in ('guest_daily', 'member_daily', 'deep_daily', 'service_daily')
        then reset_at else null end);
  end if;
  update public.ai_chat_usage set day = d, messages = u.messages + 1,
    deeper = u.deeper + case when p_deep then 1 else 0 end,
    burst_tokens = u.burst_tokens - 1, burst_at = t,
    active_request = p_request, active_deep = p_deep, active_until = t + interval '150 seconds'
    where subject = p_subject;
  -- Guests leave no address behind, and idle guest rows are kept for one week.
  delete from public.ai_chat_usage where user_id is null and day < d - 7;
  return jsonb_build_object('allowed', true);
end;
$$;
comment on function public.reserve_ai_chat(text, uuid, boolean, uuid) is
  'Admits a chat: the reader''s allowance and answering lease, and one of the service''s answers for the day, or a refusal that takes neither. The ai service''s alone.';

-- Lets the answer go. A refund (no model was asked) gives back the reader's message, their deeper
-- answer, and the service's answer for the day. The lease is let go only by the request that holds
-- it, so an old request cannot unlock a newer one; the service's answer goes back either way, since
-- it was taken when this request was admitted.
create or replace function public.finish_ai_chat(p_subject text, p_request uuid, p_refund boolean)
  returns void
  language plpgsql
  set search_path = ''
as $$
begin
  update public.ai_chat_usage set
    messages = messages - case when p_refund then 1 else 0 end,
    deeper = deeper - case when p_refund and active_deep then 1 else 0 end,
    active_request = null, active_until = null, active_deep = false
  where subject = p_subject and active_request = p_request;
  if p_refund then
    update public.ai_service_usage set answers = greatest(0, answers - 1)
      where day = (clock_timestamp() at time zone 'UTC')::date;
  end if;
end;
$$;
comment on function public.finish_ai_chat(text, uuid, boolean) is
  'Lets a chat''s answering lease go, refunding the reader''s and the service''s allowance when no model was asked. The ai service''s alone.';

revoke all on function public.reserve_ai_chat(text, uuid, boolean, uuid), public.finish_ai_chat(text, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.reserve_ai_chat(text, uuid, boolean, uuid), public.finish_ai_chat(text, uuid, boolean)
  to service_role;
