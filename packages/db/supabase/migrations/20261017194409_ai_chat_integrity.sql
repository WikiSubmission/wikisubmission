-- Saved chats keep to what the service wrote (docs/Audits/2026-10-17-launch-audit.md, findings 13,
-- 14 and 19).
--
-- An answer brought over from the browser at sign-in is the browser's word, not the service's: a
-- share link shows that it was not shared rather than its text, and the model never reads it back
-- as its own. A new answer whose context held a protected turn is protected too, so a follow-up
-- that restates private material never reaches a link. And one account brings over at most 20
-- conversations a day and 500 in all.

-- A shared conversation as anyone with its link reads it. A protected answer, and an answer that
-- was brought over rather than written here, keep their places with their words withheld.
drop function public.ai_shared_conversation(uuid);
create function public.ai_shared_conversation(p_share uuid)
  returns table (
    title text,
    shared_at timestamptz,
    role text,
    text text,
    sources jsonb,
    withheld boolean,
    imported boolean,
    seq integer
  )
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select c.title, c.shared_at, m.role,
    case when m.protected or (m.imported and m.role = 'assistant') then '' else m.text end,
    case when m.protected or m.imported then '[]'::jsonb else m.sources end,
    m.protected,
    m.imported and m.role = 'assistant',
    m.seq
  from public.ai_conversations c
  join public.ai_messages m on m.conversation_id = c.id
  where c.share_id = p_share and m.seq <= c.shared_through and m.status = 'done'
  order by m.seq
$$;
revoke all on function public.ai_shared_conversation(uuid) from public;
grant execute on function public.ai_shared_conversation(uuid) to anon, authenticated, service_role;

-- Begins a send in a conversation of p_user's: makes the conversation if it is new, keeps the
-- message once under its request (a repeat of a failed or stopped send replaces that answer, a
-- repeat of an answered one is refused), holds the conversation for the answer, and returns the
-- finished turns before it, as the model's context, with whether any of them is protected. A
-- protected answer is left out unless p_staff (the account may read private material now), and an
-- answer brought over from the browser is always left out: the service did not write it.
create or replace function public.ai_chat_begin(
  p_user uuid,
  p_conversation uuid,
  p_request uuid,
  p_text text,
  p_scope text,
  p_work uuid,
  p_staff boolean,
  p_turns integer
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
begin
  if p_text is null or char_length(btrim(p_text)) = 0 or char_length(p_text) > 20000 then
    raise exception 'a message has words';
  end if;
  insert into public.ai_conversations (id, user_id, title, scope, work)
    values (p_conversation, p_user, left(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), 120),
      coalesce(nullif(p_scope, ''), 'everything'), p_work)
    on conflict (id) do nothing;
  select * into c from public.ai_conversations where id = p_conversation for update;
  if c.user_id <> p_user then raise exception 'not your conversation' using errcode = 'insufficient_privilege'; end if;
  if c.answering_until > now() and c.answering_request is distinct from p_request then
    raise exception 'an answer is already being written';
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

revoke all on function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer) to service_role;

-- Brings a conversation held in the browser before signing in into the account, at the person's
-- asking. Its messages are marked imported: they were not written here, and nothing later reads
-- them as the service's own. At most 20 a day and 500 in all for one account.
create or replace function public.import_ai_conversation(p_conversation uuid, p_scope text, p_messages jsonb)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
  m jsonb;
  i integer := 0;
  first_text text;
begin
  if me is null then raise exception 'sign in' using errcode = 'insufficient_privilege'; end if;
  if jsonb_typeof(p_messages) <> 'array' or jsonb_array_length(p_messages) = 0
    or jsonb_array_length(p_messages) > 100 then
    raise exception 'a conversation brought over has 1 to 100 messages';
  end if;
  first_text := p_messages -> 0 ->> 'text';
  if (p_messages -> 0 ->> 'role') <> 'user' or coalesce(btrim(first_text), '') = '' then
    raise exception 'a conversation opens with a question';
  end if;
  -- Two imports at once from one account count each other.
  perform pg_advisory_xact_lock(hashtext('import_ai_conversation:' || me::text));
  if (
    select count(*) from public.ai_conversations c
    where c.user_id = me and c.created_at > now() - interval '1 day'
      and exists (select 1 from public.ai_messages x where x.conversation_id = c.id and x.seq = 0 and x.imported)
  ) >= 20 then
    raise exception 'twenty conversations brought over a day' using errcode = '54000';
  end if;
  if (
    select count(*) from public.ai_conversations c
    where c.user_id = me
      and exists (select 1 from public.ai_messages x where x.conversation_id = c.id and x.seq = 0 and x.imported)
  ) >= 500 then
    raise exception 'five hundred conversations brought over in all' using errcode = '54000';
  end if;
  insert into public.ai_conversations (id, user_id, title, scope)
    values (p_conversation, me, left(btrim(regexp_replace(first_text, '\s+', ' ', 'g')), 120),
      coalesce(nullif(p_scope, ''), 'everything'));
  for m in select * from jsonb_array_elements(p_messages) loop
    if (m ->> 'role') not in ('user', 'assistant') or coalesce(m ->> 'text', '') = ''
      or char_length(m ->> 'text') > 20000 then
      raise exception 'a message is a question or an answer, with words';
    end if;
    insert into public.ai_messages (conversation_id, seq, role, text, sources, request_id, imported)
      values (p_conversation, i, m ->> 'role', m ->> 'text',
        case when jsonb_typeof(m -> 'sources') = 'array' then m -> 'sources' else '[]'::jsonb end,
        gen_random_uuid(), true);
    i := i + 1;
  end loop;
end $$;

revoke all on function public.import_ai_conversation(uuid, text, jsonb) from public, anon;
grant execute on function public.import_ai_conversation(uuid, text, jsonb) to authenticated;
