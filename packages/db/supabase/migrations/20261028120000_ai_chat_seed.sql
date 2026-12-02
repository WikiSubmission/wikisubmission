-- A follow-up to an overview is saved from its first send. A signed-in reader who follows up a
-- search's overview, or a page's, sends the question and the overview with that first message
-- (`p_seed`), and the conversation opens on them. The service says whether it vouches for the
-- overview: one it sealed, or one stored as a page's account. A vouched one is the service's own,
-- read back as context and shown on a share link; one it cannot vouch for is kept as brought over,
-- like a conversation saved from the browser.

drop function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer);

-- Begins a send in a conversation of p_user's: makes the conversation if it is new, keeps the
-- message once under its request (a repeat of a failed or stopped send replaces that answer, a
-- repeat of an answered one is refused), holds the conversation for the answer, and returns the
-- finished turns before it, as the model's context, with whether any of them is protected. A
-- protected answer is left out unless p_staff (the account may read private material now), and an
-- answer brought over from the browser is always left out: the service did not write it. A new
-- conversation with p_seed ({question, text, sources, vouched}) opens on that question and answer,
-- and is named by the question; p_seed is ignored once the conversation has messages.
create function public.ai_chat_begin(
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
  if c.user_id <> p_user then raise exception 'not your conversation' using errcode = 'insufficient_privilege'; end if;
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

revoke all on function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer, jsonb) from public, anon, authenticated;
grant execute on function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer, jsonb) to service_role;
