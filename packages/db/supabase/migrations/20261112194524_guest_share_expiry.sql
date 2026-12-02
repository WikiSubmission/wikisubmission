-- Guest links expire after 30 days, even if the cleanup worker is unavailable.
create or replace function public.ai_shared_conversation(p_share uuid)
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
  and (c.user_id is not null or c.created_at > now() - interval '30 days')
  order by m.seq
$$;
