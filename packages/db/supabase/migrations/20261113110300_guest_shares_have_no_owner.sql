-- Two things a guest's shared chat, a conversation with no owner, got wrong.
--
-- The usage read counted its questions as messages accounts sent: the day's messages are those of
-- saved conversations that have an owner, as the accounts beside them are.
create or replace function public.ai_usage_days(p_days integer default 30)
  returns table (day date, answers integer, overviews integer, searches integer,
    microdollars bigint, accounts integer, messages integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  last_day date := (now() at time zone 'UTC')::date;
  first_day date := last_day - (least(greatest(coalesce(p_days, 30), 1), 365) - 1);
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads AI usage' using errcode = '42501';
  end if;
  return query
  with days as (
    select g::date as d from generate_series(first_day, last_day, interval '1 day') g
  ), asked as (
    select (m.created_at at time zone 'UTC')::date as d,
      count(distinct c.user_id)::integer as accounts, count(*)::integer as messages
    from public.ai_messages m
    join public.ai_conversations c on c.id = m.conversation_id
    where m.role = 'user' and not m.imported and c.user_id is not null
      and m.created_at >= (first_day::timestamp at time zone 'UTC')
    group by 1
  )
  select days.d, coalesce(s.answers, 0), coalesce(s.overviews, 0), coalesce(s.searches, 0),
    coalesce(s.microdollars + s.overview_microdollars, 0)::bigint, coalesce(a.accounts, 0),
    coalesce(a.messages, 0)
  from days
  left join public.ai_service_usage s on s.day = days.d
  left join asked a on a.d = days.d
  order by days.d;
end;
$$;

-- And the three chat functions compared the owner with `<>`, which is null, never true, when the
-- conversation has none, so an account that knew a guest share's id could have written into it.
-- Each asks whether the owner is distinct from the caller. Nothing else in them changes.
create or replace function public.ai_chat_open(
  p_user uuid,
  p_conversation uuid,
  p_scope text,
  p_work uuid,
  p_seed jsonb
) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  c public.ai_conversations;
  opening text := nullif(btrim(coalesce(p_seed ->> 'question', '')), '');
begin
  if opening is null or char_length(opening) > 20000
    or coalesce(p_seed ->> 'text', '') = '' or char_length(p_seed ->> 'text') > 20000 then
    raise exception 'an opening is a question and an answer, with words';
  end if;
  insert into public.ai_conversations (id, user_id, title, scope, work)
    values (p_conversation, p_user, left(btrim(regexp_replace(opening, '\s+', ' ', 'g')), 120),
      coalesce(nullif(p_scope, ''), 'everything'), p_work)
    on conflict (id) do nothing;
  select * into c from public.ai_conversations where id = p_conversation for update;
  if c.user_id is distinct from p_user then
    raise exception 'not your conversation' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.ai_messages where conversation_id = c.id) then
    insert into public.ai_messages (conversation_id, seq, role, text, request_id)
      values (c.id, 0, 'user', opening, gen_random_uuid());
    insert into public.ai_messages (conversation_id, seq, role, text, sources, request_id, imported)
      values (c.id, 1, 'assistant', p_seed ->> 'text',
        case when jsonb_typeof(p_seed -> 'sources') = 'array' then p_seed -> 'sources' else '[]'::jsonb end,
        gen_random_uuid(), not coalesce((p_seed ->> 'vouched')::boolean, false));
  end if;
end $$;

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
    raise exception 'an answer is already being written';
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
        answering_until = now() + interval '150 seconds',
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

create or replace function public.ai_chat_finish(
  p_user uuid,
  p_conversation uuid,
  p_request uuid,
  p_text text,
  p_sources jsonb,
  p_status text,
  p_protected boolean,
  p_model text
) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  c public.ai_conversations;
begin
  select * into c from public.ai_conversations where id = p_conversation for update;
  if not found then return; end if;
  if c.user_id is distinct from p_user then raise exception 'not your conversation' using errcode = 'insufficient_privilege'; end if;
  if not exists (
    select 1 from public.ai_messages where conversation_id = c.id and request_id = p_request and role = 'user'
  ) then
    raise exception 'no such send';
  end if;
  delete from public.ai_messages where conversation_id = c.id and request_id = p_request and role = 'assistant';
  insert into public.ai_messages (conversation_id, seq, role, text, sources, status, request_id, protected, model)
    values (
      c.id,
      (select coalesce(max(seq) + 1, 0) from public.ai_messages where conversation_id = c.id),
      'assistant',
      left(coalesce(p_text, ''), 20000),
      coalesce(p_sources, '[]'::jsonb),
      p_status,
      p_request,
      p_protected,
      p_model
    );
  update public.ai_conversations
    set answering_request = null, answering_until = null, updated_at = now()
    where id = c.id and answering_request = p_request;
end $$;
