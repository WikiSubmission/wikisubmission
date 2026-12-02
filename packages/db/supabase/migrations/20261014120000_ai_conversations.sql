-- Saved conversations with SubmissionAI, for a signed-in account (docs/Audits/2026-10-14-ai-chat-audit.md,
-- Phase 1). Runtime data, each account's own, never copied down.
--
-- The server owns the transcript: the ai service writes every message through ai_chat_begin and
-- ai_chat_finish, as the service role, so an assistant message is only ever one the service wrote.
-- The browser reads its own conversations, removes them, and brings over a conversation it had
-- before signing in (marked imported). An answer made while the account could read the Library's
-- private material is marked protected, and is withheld once the account no longer can.

create table public.ai_conversations (
  -- Made in the browser, so a conversation has its address before its first answer arrives.
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- What it draws on: a scope's slug, or a Library work by its id.
  scope text not null default 'everything' check (char_length(scope) between 1 and 60),
  work uuid references public.library_works (id) on delete set null,
  -- The answer being written, and how long it may hold the conversation, so two devices cannot
  -- write one conversation at once. Longer than the service's own deadline.
  answering_request uuid,
  answering_until timestamptz,
  -- A link the owner made to share it, read by anyone who has it; none until they make one. It
  -- shows the conversation as it stood when shared (through `shared_through`, a message's seq).
  share_id uuid unique,
  shared_through integer,
  shared_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create index ai_conversations_work_idx on public.ai_conversations (work);

comment on table public.ai_conversations is
  'Each account''s saved conversations with SubmissionAI. Private runtime data; written by the ai service.';

create table public.ai_messages (
  id uuid primary key default public.uuid7(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  -- The order the server gave it.
  seq integer not null check (seq >= 0),
  role text not null check (role in ('user', 'assistant')),
  text text not null check (char_length(text) <= 20000),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  -- An assistant message: answered whole, stopped partway, or failed.
  status text not null default 'done' check (status in ('done', 'stopped', 'failed')),
  -- The send it belongs to, so a send repeated (a retry, a second tap) is one message.
  request_id uuid not null,
  -- Made while the account could read private Library material: withheld once it cannot.
  protected boolean not null default false,
  -- Brought over from the browser at sign-in rather than written here.
  imported boolean not null default false,
  model text,
  created_at timestamptz not null default now(),
  unique (conversation_id, seq),
  unique (conversation_id, request_id, role)
);

comment on table public.ai_messages is
  'The messages of saved conversations, in order. Private runtime data; written by the ai service.';

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

create policy "Members read their own conversations" on public.ai_conversations
  for select to authenticated using (user_id = (select auth.uid()));
-- A protected answer is not read directly once its account lost the role that opened its sources;
-- ai_conversation_messages shows that it was withheld.
create policy "Members read their own messages" on public.ai_messages
  for select to authenticated using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
    and (not protected or public.has_role('contributor'))
  );

grant select on public.ai_conversations, public.ai_messages to authenticated;
grant all on public.ai_conversations, public.ai_messages to service_role;

create index ai_messages_conversation_idx on public.ai_messages (conversation_id, seq);

/* The ai service's side: begin a send, finish its answer. Service role only. */

-- Begins a send in a conversation of p_user's: makes the conversation if it is new, keeps the
-- message once under its request (a repeat of a failed or stopped send replaces that answer, a
-- repeat of an answered one is refused), holds the conversation for the answer, and returns the
-- finished turns before it, as the model's context. A protected answer is left out of them unless
-- p_staff (the account may read private material now).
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

  select coalesce(jsonb_agg(jsonb_build_object('role', role, 'text', text) order by seq), '[]'::jsonb)
    into turns
    from (
      select role, text, seq from public.ai_messages
      where conversation_id = c.id and seq < asked.seq and status = 'done' and (p_staff or not protected)
      order by seq desc
      limit greatest(p_turns, 0)
    ) recent;
  return jsonb_build_object('turns', turns, 'seq', asked.seq);
end $$;

-- Keeps the answer to a send as the service wrote it, after its question, and lets the
-- conversation go. Nothing is kept when the conversation was removed meanwhile.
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
  if c.user_id <> p_user then raise exception 'not your conversation' using errcode = 'insufficient_privilege'; end if;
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

revoke all on function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer) from public, anon, authenticated;
revoke all on function public.ai_chat_finish(uuid, uuid, uuid, text, jsonb, text, boolean, text) from public, anon, authenticated;
grant execute on function public.ai_chat_begin(uuid, uuid, uuid, text, text, uuid, boolean, integer) to service_role;
grant execute on function public.ai_chat_finish(uuid, uuid, uuid, text, jsonb, text, boolean, text) to service_role;

/* The account's side: read, remove, bring over. */

-- A conversation's messages in order, as its owner may read them now: a protected answer whose
-- account can no longer read private material keeps its place, its words withheld.
create or replace function public.ai_conversation_messages(p_conversation uuid)
  returns table (
    id uuid,
    seq integer,
    role text,
    text text,
    sources jsonb,
    status text,
    imported boolean,
    withheld boolean,
    created_at timestamptz
  )
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select m.id, m.seq, m.role,
    case when m.protected and not public.has_role('contributor') then '' else m.text end,
    case when m.protected and not public.has_role('contributor') then '[]'::jsonb else m.sources end,
    m.status, m.imported,
    m.protected and not public.has_role('contributor'),
    m.created_at
  from public.ai_messages m
  join public.ai_conversations c on c.id = m.conversation_id
  where c.id = p_conversation and c.user_id = auth.uid()
  order by m.seq
$$;

-- Removes one of the account's conversations, or (null) every one of them, with their messages.
create or replace function public.remove_ai_conversations(p_conversation uuid) returns integer
  language plpgsql
  security definer
  set search_path = ''
as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = 'insufficient_privilege'; end if;
  delete from public.ai_conversations
    where user_id = auth.uid() and (p_conversation is null or id = p_conversation);
  get diagnostics n = row_count;
  return n;
end $$;

-- Brings a conversation held in the browser before signing in into the account, at the person's
-- asking. Its messages are marked imported: they were not written here, and nothing later reads
-- them as the service's own.
create or replace function public.import_ai_conversation(p_conversation uuid, p_scope text, p_messages jsonb)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  m jsonb;
  i integer := 0;
  first_text text;
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = 'insufficient_privilege'; end if;
  if jsonb_typeof(p_messages) <> 'array' or jsonb_array_length(p_messages) = 0
    or jsonb_array_length(p_messages) > 100 then
    raise exception 'a conversation brought over has 1 to 100 messages';
  end if;
  first_text := p_messages -> 0 ->> 'text';
  if (p_messages -> 0 ->> 'role') <> 'user' or coalesce(btrim(first_text), '') = '' then
    raise exception 'a conversation opens with a question';
  end if;
  insert into public.ai_conversations (id, user_id, title, scope)
    values (p_conversation, auth.uid(), left(btrim(regexp_replace(first_text, '\s+', ' ', 'g')), 120),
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

revoke all on function public.ai_conversation_messages(uuid) from public, anon;
revoke all on function public.remove_ai_conversations(uuid) from public, anon;
revoke all on function public.import_ai_conversation(uuid, text, jsonb) from public, anon;
grant execute on function public.ai_conversation_messages(uuid) to authenticated;
grant execute on function public.remove_ai_conversations(uuid) to authenticated;
grant execute on function public.import_ai_conversation(uuid, text, jsonb) to authenticated;

/* Sharing: a link the owner makes, off until they do. */

-- Shares one of the account's conversations as it stands now, under a link made the first time
-- and kept after, so a link shared before carries on to the newer messages once shared again.
create or replace function public.share_ai_conversation(p_conversation uuid) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare link uuid;
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = 'insufficient_privilege'; end if;
  update public.ai_conversations
    set share_id = coalesce(share_id, gen_random_uuid()),
        shared_through = (select max(seq) from public.ai_messages where conversation_id = p_conversation),
        shared_at = now()
    where id = p_conversation and user_id = auth.uid()
    returning share_id into link;
  if link is null then raise exception 'no such conversation'; end if;
  return link;
end $$;

-- Takes a conversation's link away: it no longer opens anything, and sharing again makes a new one.
create or replace function public.unshare_ai_conversation(p_conversation uuid) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = 'insufficient_privilege'; end if;
  update public.ai_conversations
    set share_id = null, shared_through = null, shared_at = null
    where id = p_conversation and user_id = auth.uid();
end $$;

-- A shared conversation as anyone with its link reads it: its title, when it was shared, and its
-- finished messages through that point. An answer made from private Library material is never
-- shown on a link, whoever reads it; its place says so.
create or replace function public.ai_shared_conversation(p_share uuid)
  returns table (title text, shared_at timestamptz, role text, text text, sources jsonb, withheld boolean, seq integer)
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select c.title, c.shared_at, m.role,
    case when m.protected then '' else m.text end,
    case when m.protected then '[]'::jsonb else m.sources end,
    m.protected,
    m.seq
  from public.ai_conversations c
  join public.ai_messages m on m.conversation_id = c.id
  where c.share_id = p_share and m.seq <= c.shared_through and m.status = 'done'
  order by m.seq
$$;

revoke all on function public.share_ai_conversation(uuid) from public, anon;
revoke all on function public.unshare_ai_conversation(uuid) from public, anon;
revoke all on function public.ai_shared_conversation(uuid) from public;
grant execute on function public.share_ai_conversation(uuid) to authenticated;
grant execute on function public.unshare_ai_conversation(uuid) to authenticated;
grant execute on function public.ai_shared_conversation(uuid) to anon, authenticated;

