-- A follow-up to an overview is a conversation from the moment it is opened: a signed-in reader
-- who asks a follow-up of a search's overview, or a page's, has it saved at once with the
-- question and the overview, in their history and shareable, before they write anything. The
-- service says whether it vouches for the overview, as ai_chat_begin's seed does: a vouched one is
-- the service's own; one it cannot vouch for is kept as brought over. Opening the same one again
-- changes nothing.
create function public.ai_chat_open(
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
  if c.user_id <> p_user then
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

revoke all on function public.ai_chat_open(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ai_chat_open(uuid, uuid, text, uuid, jsonb) to service_role;
