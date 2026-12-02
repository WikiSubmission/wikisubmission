-- A deeper answer has its own clock, 240 seconds where a fast one has 120 (`DEEP` in
-- functions/ai/wikisubmission.ts), so the two leases that hold a chat while it is answered outlast
-- it: the reader's (reserve_ai_chat, which knows the answer is deeper) and the conversation's
-- (ai_chat_begin, which reads it from the reader's admission just made). Both stay 150 seconds for
-- a fast answer. A send refused while another answer is written says how long the lease has left,
-- so the service can say when to ask again rather than fail (docs/Audits/2026-11-15-product-audit.md,
-- finding 11, and section D). The signatures stay.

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
    active_request = p_request, active_deep = p_deep,
    active_until = t + case when p_deep then interval '300 seconds' else interval '150 seconds' end
    where subject = p_subject;
  -- Guests leave no address behind, and idle guest rows are kept for one week.
  delete from public.ai_chat_usage where user_id is null and day < d - 7;
  return jsonb_build_object('allowed', true);
end;
$$;

create or replace function public.ai_chat_begin(
  p_user uuid,
  p_conversation uuid,
  p_request uuid,
  p_text text,
  p_scope text,
  p_work uuid,
  p_staff boolean,
  p_turns integer,
  p_seed jsonb default null
) returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  c public.ai_conversations;
  asked public.ai_messages;
  next_seq integer;
  turns jsonb;
  held boolean;
  opening text := nullif(btrim(coalesce(p_seed ->> 'question', '')), '');
  -- A deeper answer, admitted just before by reserve_ai_chat, holds the conversation as long as
  -- it holds the reader.
  held_for interval := case when coalesce((
    select u.active_deep from public.ai_chat_usage u
    where u.subject = 'user:' || p_user::text and u.user_id = p_user and u.active_until > now()
  ), false) then interval '300 seconds' else interval '150 seconds' end;
begin
  if p_text is null or char_length(btrim(p_text)) = 0 or char_length(p_text) > 20000 then
    raise exception 'a message has words';
  end if;
  if p_seed is not null and (
    opening is null or char_length(opening) > 20000
    or coalesce(p_seed ->> 'text', '') = '' or char_length(p_seed ->> 'text') > 20000
  ) then
    raise exception 'an opening is a question and an answer, with words';
  end if;
  insert into public.ai_conversations (id, user_id, title, scope, work)
    values (p_conversation, p_user,
      left(btrim(regexp_replace(coalesce(opening, p_text), '\s+', ' ', 'g')), 120),
      coalesce(nullif(p_scope, ''), 'everything'), p_work)
    on conflict (id) do nothing;
  select * into c from public.ai_conversations where id = p_conversation for update;
  if c.user_id is distinct from p_user then raise exception 'not your conversation' using errcode = 'insufficient_privilege'; end if;
  if c.answering_until > now() and c.answering_request is distinct from p_request then
    raise exception 'an answer is already being written, % seconds left',
      greatest(1, ceil(extract(epoch from c.answering_until - now()))::integer);
  end if;

  if p_seed is not null and not exists (select 1 from public.ai_messages where conversation_id = c.id) then
    insert into public.ai_messages (conversation_id, seq, role, text, request_id)
      values (c.id, 0, 'user', opening, gen_random_uuid());
    insert into public.ai_messages (conversation_id, seq, role, text, sources, request_id, imported)
      values (c.id, 1, 'assistant', p_seed ->> 'text',
        case when jsonb_typeof(p_seed -> 'sources') = 'array' then p_seed -> 'sources' else '[]'::jsonb end,
        gen_random_uuid(), not coalesce((p_seed ->> 'vouched')::boolean, false));
  end if;

  select * into asked from public.ai_messages
    where conversation_id = c.id and request_id = p_request and role = 'user';
  if found then
    if exists (
      select 1 from public.ai_messages
      where conversation_id = c.id and request_id = p_request and role = 'assistant' and status = 'done'
    ) then
      raise exception 'already answered';
    end if;
    delete from public.ai_messages
      where conversation_id = c.id and request_id = p_request and role = 'assistant';
  else
    select coalesce(max(seq) + 1, 0) into next_seq from public.ai_messages where conversation_id = c.id;
    insert into public.ai_messages (conversation_id, seq, role, text, request_id)
      values (c.id, next_seq, 'user', p_text, p_request)
      returning * into asked;
  end if;

  update public.ai_conversations
    set answering_request = p_request,
        answering_until = now() + held_for,
        updated_at = now()
    where id = c.id;

  select coalesce(jsonb_agg(jsonb_build_object('role', role, 'text', text) order by seq), '[]'::jsonb),
      coalesce(bool_or(protected), false)
    into turns, held
    from (
      select role, text, seq, protected from public.ai_messages
      where conversation_id = c.id and seq < asked.seq and status = 'done'
        and (p_staff or not protected)
        and not (imported and role = 'assistant')
      order by seq desc
      limit greatest(p_turns, 0)
    ) recent;
  return jsonb_build_object('turns', turns, 'seq', asked.seq, 'protected', held);
end $$;
