-- Saved conversations hold: the service begins and finishes every send (an account cannot write
-- an answer of its own), a send repeated is one message, two sends cannot answer one conversation
-- at once, an account reads and removes its own conversations alone, a protected answer is
-- withheld from an account that can no longer read private material and kept out of its context,
-- a conversation brought over is marked imported, never read back as the service's context and
-- never shown on a link as an answer, an account brings over at most 20 a day and 500 in all, a
-- context that holds a protected answer says so (the answer to it is then protected), a shared
-- link shows the conversation as it was shared and never a protected answer, a follow-up to an
-- overview opens on it (as the service's own only when the service vouches for it), and closing
-- the account removes them all.
-- A guest's chat is kept only as shared, by the service, with no owner, and reads back on its
-- link as any shared chat; no account reads it as its own.
-- Its own rows only; all rolled back.
begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  convo uuid := gen_random_uuid();
  brought uuid := gen_random_uuid();
  seeded uuid := gen_random_uuid();
  unvouched uuid := gen_random_uuid();
  r1 uuid := gen_random_uuid();
  r2 uuid := gen_random_uuid();
  r3 uuid := gen_random_uuid();
  got jsonb;
  link uuid;
  brought_link uuid;
  state text;
  n integer;
  refused boolean;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data) values
    (a, a::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (b, b::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (c, c::text || '@check.local', 'authenticated', 'authenticated', '{}');

  -- The service: a first send makes the conversation, with no context before it.
  got := public.ai_chat_begin(a, convo, r1, 'What is Submission?', 'everything', null, false, 8);
  if jsonb_array_length(got -> 'turns') <> 0 then raise exception 'a first send came with context'; end if;
  if (select title from public.ai_conversations where id = convo) <> 'What is Submission?' then
    raise exception 'a conversation was not named by its first question';
  end if;

  -- While it is answered, another send waits, told how long the answer may still hold it.
  refused := false;
  begin perform public.ai_chat_begin(a, convo, r2, 'And then?', 'everything', null, false, 8);
  exception when raise_exception then
    refused := true;
    if sqlerrm !~ 'already being written, \d+ seconds left' then
      raise exception 'a send refused while another is written did not say how long (%)', sqlerrm;
    end if;
  end;
  if not refused then raise exception 'two sends answered one conversation at once'; end if;
  -- A fast answer holds the conversation 150 seconds.
  if not exists (select 1 from public.ai_conversations where id = convo
      and answering_until between now() + interval '140 seconds' and now() + interval '160 seconds') then
    raise exception 'a fast answer did not hold its conversation 150 seconds';
  end if;

  perform public.ai_chat_finish(a, convo, r1, 'Submission is ...', '[]', 'done', true, 'check');
  if (select answering_request from public.ai_conversations where id = convo) is not null then
    raise exception 'a finished answer kept the conversation';
  end if;

  -- The same send again, once answered, is refused; one that failed is answered again in its place.
  refused := false;
  begin perform public.ai_chat_begin(a, convo, r1, 'What is Submission?', 'everything', null, false, 8);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'an answered send was sent again'; end if;

  got := public.ai_chat_begin(a, convo, r2, 'And then?', 'everything', null, false, 8);
  -- The protected answer is not context for an account without the role, so the question alone is.
  if jsonb_array_length(got -> 'turns') <> 1 then
    raise exception 'a protected answer was context for an account that cannot read it (%)', got;
  end if;
  if (got ->> 'protected')::boolean then raise exception 'a context without a protected answer was said to hold one'; end if;
  perform public.ai_chat_finish(a, convo, r2, '', '[]', 'failed', false, 'check');
  got := public.ai_chat_begin(a, convo, r2, 'And then?', 'everything', null, true, 8);
  if jsonb_array_length(got -> 'turns') <> 2 then raise exception 'staff context lacked the protected answer'; end if;
  if not (got ->> 'protected')::boolean then raise exception 'a context holding a protected answer did not say so'; end if;
  perform public.ai_chat_finish(a, convo, r2, 'Then ...', '[]', 'done', false, 'check');
  select count(*) into n from public.ai_messages where conversation_id = convo;
  if n <> 4 then raise exception 'a retried send left % messages, not 4', n; end if;

  -- Another account cannot send in it.
  refused := false;
  begin perform public.ai_chat_begin(b, convo, r3, 'Mine now?', 'everything', null, false, 8);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'one account sent in another''s conversation'; end if;

  -- The accounts: neither may write a message or begin a send; each reads its own alone.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.ai_chat_finish(a, convo, r3, 'Forged', '[]', 'done', false, 'me');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'an account wrote an answer of its own'; end if;
  select count(*) into n from public.ai_messages where conversation_id = convo;
  if n <> 3 then raise exception 'a member read % messages, the protected answer among them', n; end if;
  select count(*) into n from public.ai_conversation_messages(convo) where withheld;
  if n <> 1 then raise exception 'the protected answer was not marked withheld'; end if;
  if exists (select 1 from public.ai_conversation_messages(convo) where withheld and text <> '') then
    raise exception 'a withheld answer showed its words';
  end if;

  perform public.import_ai_conversation(brought, 'everything',
    '[{"role": "user", "text": "Hello?"}, {"role": "assistant", "text": "Peace.", "sources": [{"kind": "verse", "label": "1:1", "chapter": 1, "verse": 1}]}]');
  -- An answer brought over is the browser's word: a link never shows it as SubmissionAI's.
  brought_link := public.share_ai_conversation(brought);
  execute 'set local role anon';
  select count(*) into n from public.ai_shared_conversation(brought_link)
    where role = 'assistant' and imported and text = '' and sources = '[]'::jsonb;
  if n <> 1 then raise exception 'a shared link showed an answer brought over from the browser'; end if;
  if exists (select 1 from public.ai_shared_conversation(brought_link) where role = 'user' and imported) then
    raise exception 'a question brought over was marked as a withheld answer';
  end if;
  execute 'set local role authenticated';

  -- Its owner renames it; another account cannot.
  perform public.rename_ai_conversation(convo, '  Nineteen,   explained ');
  if (select title from public.ai_conversations where id = convo) <> 'Nineteen, explained' then
    raise exception 'a chat was not renamed as asked';
  end if;

  -- Not shared until its owner shares it; then anyone with the link reads it, protected words aside.
  link := public.share_ai_conversation(convo);
  execute 'set local role anon';
  select count(*) into n from public.ai_shared_conversation(link);
  if n <> 4 then raise exception 'a shared link showed % messages, not 4', n; end if;
  if exists (select 1 from public.ai_shared_conversation(link) where withheld and text <> '') then
    raise exception 'a shared link showed a protected answer';
  end if;
  select count(*) into n from public.ai_shared_conversation(gen_random_uuid());
  if n <> 0 then raise exception 'a link that was never made opened a conversation'; end if;
  execute 'set local role authenticated';
  perform public.unshare_ai_conversation(convo);
  execute 'set local role anon';
  select count(*) into n from public.ai_shared_conversation(link);
  if n <> 0 then raise exception 'a link taken away still opened the conversation'; end if;
  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.ai_conversations;
  if n <> 0 then raise exception 'one account read another''s conversations'; end if;
  select count(*) into n from public.ai_conversation_messages(convo);
  if n <> 0 then raise exception 'one account read another''s messages'; end if;
  perform public.remove_ai_conversations(null);
  refused := false;
  begin perform public.rename_ai_conversation(convo, 'Mine');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'one account renamed another''s chat'; end if;
  execute 'reset role';

  if (select count(*) from public.ai_conversations where user_id = a) <> 2 then
    raise exception 'removing one account''s conversations touched another''s';
  end if;
  if exists (select 1 from public.ai_messages where conversation_id = brought and not imported) then
    raise exception 'a conversation brought over was not marked imported';
  end if;
  -- Nor is it the model's context: the question is, the answer brought over is not.
  got := public.ai_chat_begin(a, brought, r3, 'Go on', 'everything', null, true, 8);
  if got -> 'turns' <> '[{"role": "user", "text": "Hello?"}]'::jsonb then
    raise exception 'an answer brought over was read back as context (%)', got;
  end if;
  perform public.ai_chat_finish(a, brought, r3, 'Gone on.', '[]', 'done', false, 'check');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.remove_ai_conversations(brought);
  execute 'reset role';
  if exists (select 1 from public.ai_conversations where id = brought) then
    raise exception 'a removed conversation stayed';
  end if;

  -- One account brings over twenty conversations a day, and five hundred in all.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  for n in 1..20 loop
    perform public.import_ai_conversation(gen_random_uuid(), 'everything', '[{"role": "user", "text": "Hello?"}]');
  end loop;
  state := null;
  begin perform public.import_ai_conversation(gen_random_uuid(), 'everything', '[{"role": "user", "text": "Hello?"}]');
  exception when others then state := sqlstate; end;
  if state is distinct from '54000' then raise exception 'a 21st conversation brought over in a day was taken (%)', state; end if;
  execute 'reset role';
  with made as (
    insert into public.ai_conversations (id, user_id, title, created_at)
    select gen_random_uuid(), c, 'Old', now() - interval '2 days' from generate_series(1, 500)
    returning id
  )
  insert into public.ai_messages (conversation_id, seq, role, text, request_id, imported)
  select id, 0, 'user', 'Hello?', gen_random_uuid(), true from made;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  state := null;
  begin perform public.import_ai_conversation(gen_random_uuid(), 'everything', '[{"role": "user", "text": "Hello?"}]');
  exception when others then state := sqlstate; end;
  if state is distinct from '54000' then raise exception 'a 501st conversation brought over was taken (%)', state; end if;
  execute 'reset role';

  -- A follow-up to an overview opens on it. One the service vouches for is its own: context, and
  -- shown on a link. One it cannot vouch for is kept as brought over. A seed is read only once.
  got := public.ai_chat_begin(a, seeded, r1, 'Any more?', 'everything', null, false, 8,
    '{"question": "november 19", "text": "Nineteen is ...", "sources": [], "vouched": true}');
  if got -> 'turns' <> '[{"role": "user", "text": "november 19"}, {"role": "assistant", "text": "Nineteen is ..."}]'::jsonb then
    raise exception 'a vouched opening was not the context of its follow-up (%)', got;
  end if;
  if (select title from public.ai_conversations where id = seeded) <> 'november 19' then
    raise exception 'a conversation that opens on an overview was not named by its question';
  end if;
  perform public.ai_chat_finish(a, seeded, r1, 'More ...', '[]', 'done', false, 'check');
  got := public.ai_chat_begin(a, seeded, r2, 'And?', 'everything', null, false, 8,
    '{"question": "Again", "text": "Twice", "vouched": true}');
  if (select count(*) from public.ai_messages where conversation_id = seeded) <> 5 then
    raise exception 'an opening was added to a conversation that had one';
  end if;
  perform public.ai_chat_finish(a, seeded, r2, 'And ...', '[]', 'done', false, 'check');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  link := public.share_ai_conversation(seeded);
  execute 'set local role anon';
  select count(*) into n from public.ai_shared_conversation(link) where text <> '' and not imported;
  if n <> 6 then raise exception 'a link to a vouched opening showed % messages whole, not 6', n; end if;
  execute 'reset role';

  got := public.ai_chat_begin(a, unvouched, r1, 'Any more?', 'everything', null, false, 8,
    '{"question": "november 19", "text": "Typed in a browser", "sources": [], "vouched": false}');
  if got -> 'turns' <> '[{"role": "user", "text": "november 19"}]'::jsonb then
    raise exception 'an opening the service did not vouch for was read back as context (%)', got;
  end if;
  if not exists (select 1 from public.ai_messages where conversation_id = unvouched and seq = 1 and imported) then
    raise exception 'an opening the service did not vouch for was not kept as brought over';
  end if;
  perform public.ai_chat_finish(a, unvouched, r1, 'More ...', '[]', 'done', false, 'check');

  -- A deeper answer, admitted as one, holds its conversation past its 240-second clock.
  r3 := gen_random_uuid();
  got := public.reserve_ai_chat('user:' || a::text, a, true, r3);
  if not (got ->> 'allowed')::boolean then raise exception 'a deeper answer was not admitted (%)', got; end if;
  perform public.ai_chat_begin(a, unvouched, r3, 'Deeper?', 'everything', null, false, 8);
  if not exists (select 1 from public.ai_conversations where id = unvouched
      and answering_until > now() + interval '240 seconds') then
    raise exception 'a deeper answer let its conversation go before its clock';
  end if;
  perform public.ai_chat_finish(a, unvouched, r3, 'Deeper ...', '[]', 'done', false, 'check');
  perform public.finish_ai_chat('user:' || a::text, r3, false);

  -- Closing the account removes what is left.
  delete from auth.users where id = a;
  if exists (select 1 from public.ai_messages where conversation_id = convo) then
    raise exception 'a closed account''s messages stayed';
  end if;
end;
$$;
-- A guest's share: the service keeps it with no owner, the link reads it, no account owns it.
do $$
declare
  link uuid;
  shown integer;
  shared uuid;
  member uuid := gen_random_uuid();
  refused boolean;
begin
  link := public.share_guest_conversation('everything', null, '[{"role":"user","text":"What is salat?"},{"role":"assistant","text":"The Contact Prayer.","sources":[]}]'::jsonb);
  select count(*) into shown from public.ai_shared_conversation(link);
  if shown <> 2 then raise exception 'a guest''s shared chat reads back on its link (% turns)', shown; end if;
  if exists (select 1 from public.ai_shared_conversation(link) where role = 'assistant' and (text = '' or imported)) then
    raise exception 'a guest''s answer the service vouched for is shown as its own';
  end if;
  if (select user_id from public.ai_conversations where share_id = link) is not null then
    raise exception 'a guest''s share has no owner';
  end if;
  -- No account writes into it: an owner that is null is not the caller's.
  insert into auth.users(id, email, aud, role, raw_user_meta_data) values
    (member, member::text || '@check.local', 'authenticated', 'authenticated', '{}');
  select id into shared from public.ai_conversations where share_id = link;
  refused := false;
  begin perform public.ai_chat_begin(member, shared, gen_random_uuid(), 'Mine now?', 'everything', null, false, 8);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'an account sent in a guest''s share'; end if;
  refused := false;
  begin perform public.ai_chat_open(member, shared, 'everything', null, '{"question":"q","text":"t"}'::jsonb);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'an account opened a guest''s share as its own'; end if;
  refused := false;
  begin perform public.ai_chat_finish(member, shared, gen_random_uuid(), 'Forged', '[]', 'done', false, 'check');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'an account wrote an answer into a guest''s share'; end if;
  begin
    perform public.share_guest_conversation('everything', null, '[{"role":"user","text":"alone"}]'::jsonb);
    raise exception 'a shared chat without an answer was kept';
  exception when others then
    if sqlerrm = 'a shared chat without an answer was kept' then raise; end if;
  end;
  begin
    insert into public.ai_conversations (id, user_id, title, scope) values (gen_random_uuid(), null, 'no owner, no link', 'everything');
    raise exception 'a conversation with no owner and no link was kept';
  exception when check_violation then null;
  end;
  raise notice 'a guest''s chat is kept only as shared, and its link shows it';
end $$;

rollback;
