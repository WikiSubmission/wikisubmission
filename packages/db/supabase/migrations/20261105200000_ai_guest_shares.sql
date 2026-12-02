-- A guest shares a chat as a member does: under a link that shows it as it stood. A guest's
-- conversation lives in their tab, so the share is the first and only copy the site keeps, made
-- by the AI service once it has checked its own seal on every answer (seal.ts): the words on a
-- link are the service's own, never the browser's. The copy has no owner; it exists only as
-- shared, and only the service writes one.
alter table public.ai_conversations alter column user_id drop not null;
alter table public.ai_conversations add constraint ai_conversations_guest_is_shared
  check (user_id is not null or share_id is not null);
comment on column public.ai_conversations.user_id is
  'The account the conversation belongs to; null for a guest''s shared copy, which exists only under its link.';

create function public.share_guest_conversation(p_scope text, p_work uuid, p_messages jsonb)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  convo uuid := gen_random_uuid();
  link uuid := gen_random_uuid();
  m jsonb;
  n integer := 0;
  first_question text;
begin
  if jsonb_typeof(p_messages) <> 'array' or jsonb_array_length(p_messages) < 2 then
    raise exception 'a shared chat holds a question and its answer';
  end if;
  if jsonb_array_length(p_messages) > 80 then raise exception 'too many turns'; end if;
  select m0->>'text' into first_question from jsonb_array_elements(p_messages) m0 where m0->>'role' = 'user' limit 1;
  if first_question is null then raise exception 'a shared chat opens with a question'; end if;
  insert into public.ai_conversations (id, user_id, title, scope, work, share_id, shared_at, shared_through)
    values (convo, null, left(btrim(first_question), 120), coalesce(p_scope, 'everything'), p_work, link, now(),
      jsonb_array_length(p_messages));
  for m in select * from jsonb_array_elements(p_messages) loop
    n := n + 1;
    if m->>'role' not in ('user', 'assistant') or coalesce(m->>'text', '') = '' then
      raise exception 'every turn is a question or an answer with words';
    end if;
    insert into public.ai_messages (conversation_id, request_id, seq, role, text, sources, status, protected, imported)
      values (convo, gen_random_uuid(), n, m->>'role', left(m->>'text', 20000),
        coalesce(m->'sources', '[]'::jsonb), 'done', false, false);
  end loop;
  return link;
end $$;
comment on function public.share_guest_conversation(text, uuid, jsonb) is
  'The AI service keeps a guest''s chat under a link, having checked its seal on every answer; the copy has no owner.';
revoke all on function public.share_guest_conversation(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.share_guest_conversation(text, uuid, jsonb) to service_role;
