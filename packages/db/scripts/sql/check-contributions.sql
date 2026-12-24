-- Fails (raises) when edit rights stop following the grants: a contributor without a grant reads
-- and changes nothing; a grant of an area lets them keep that area's communities and no other's,
-- nor move one out of it, nor change a contact another area shares; a request is theirs to make
-- and a developer's to decide, and an approval grants it; a member asks for one community alone,
-- a few at a time, withdraws one, and once approved keeps that community, reads its people and
-- drafts, and changes no one another community shares; every step is on the record and the news
-- reaches whoever it concerns; an admin grants and a developer takes back; a demotion ends the
-- grants and open requests the new role may not hold; a developer edits everything without a
-- grant; an account that asks and withdraws in turn is stopped at the day's count. Everything is
-- made for the test and rolled back with it.
begin;

insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000091', 'member@contributions.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000092', 'contributor@contributions.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000093', 'developer@contributions.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000094', 'admin@contributions.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000095', 'asker@contributions.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'contributor' where id = '00000000-0000-4000-8000-000000000092';
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000093';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000094';
insert into public.community_areas (id, title, position, countries) values
  ('united_states', 'United States', 1, '{US}'), ('australia', 'Australia', 13, '{AU}')
on conflict (id) do nothing;
insert into public.communities (id, name, area, published) values
  ('zzaus', 'Australia check', 'australia', true), ('zzusa', 'United States check', 'united_states', true),
  ('zzdraft', 'Draft check', 'australia', false), ('zzfour', 'Fourth check', 'australia', true);

do $$
declare
  member constant uuid := '00000000-0000-4000-8000-000000000091';
  contributor constant uuid := '00000000-0000-4000-8000-000000000092';
  developer constant uuid := '00000000-0000-4000-8000-000000000093';
  admin constant uuid := '00000000-0000-4000-8000-000000000094';
  asker constant uuid := '00000000-0000-4000-8000-000000000095';
  shared uuid;
  own uuid;
  asked uuid;
  kept uuid;
  second uuid;
  fix uuid;
  third uuid;
  refused boolean;
  bucket text;
  n bigint;
begin
  insert into public.contacts (name) values ('Shared check person') returning id into shared;
  insert into public.community_contacts (community_id, contact_id) values ('zzaus', shared), ('zzusa', shared);
  insert into public.contacts (name) values ('Australia check person') returning id into own;
  insert into public.community_contacts (community_id, contact_id) values ('zzaus', own);

  execute 'set local role authenticated';

  -- Without a grant a contributor changes nothing, though they read.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  refused := false;
  begin
    perform public.save_community('zzaus', '{"description": "no grant"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor without a grant changed a community'; end if;
  select count(*) into n from public.communities where id in ('zzaus', 'zzusa');
  if n <> 2 then raise exception 'a contributor without a grant read % of 2 communities', n; end if;

  -- They ask for Australia; a member cannot ask, and a scope the concern has not is refused.
  asked := public.request_contribution('communities', 'australia', 'I keep Melbourne');
  if asked is null then raise exception 'a request was not made'; end if;
  if public.request_contribution('communities', 'australia', 'again') <> asked then
    raise exception 'asking again opened a second request';
  end if;
  refused := false;
  begin
    perform public.request_contribution('communities', 'atlantis');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a request named no such area'; end if;
  refused := false;
  begin
    perform public.decide_contribution_request(asked, true);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor approved their own request'; end if;

  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  refused := false;
  begin
    perform public.request_contribution('music');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member asked to edit'; end if;

  -- A developer reads the request and approves it, which grants it.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  select count(*) into n from public.contribution_requests where id = asked and status = 'pending';
  if n <> 1 then raise exception 'a developer did not see the open request'; end if;
  perform public.decide_contribution_request(asked, true);
  select count(*) into n from public.contribution_grants
    where profile_id = contributor and concern = 'communities' and scope = 'australia';
  if n <> 1 then raise exception 'an approval did not grant'; end if;
  -- A developer edits without a grant of their own.
  perform public.save_community('zzusa', '{"description": "by a developer"}');

  -- With Australia granted, the contributor keeps Australia's communities and no other's.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  perform public.save_community('zzaus', '{"description": "granted"}');
  refused := false;
  begin
    perform public.save_community('zzusa', '{"description": "not granted"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'an Australia grant changed a United States community'; end if;
  refused := false;
  begin
    perform public.save_community('zzaus', '{"area": "united_states"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'an Australia grant moved a community out of Australia'; end if;
  -- A contact Australia shares with the United States is not theirs alone to change.
  refused := false;
  begin
    perform public.save_contact(null, '{"name": "Renamed"}', shared);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'an Australia grant changed a contact the United States shares'; end if;
  -- A contact of theirs alone they change from its own page, which names no community (empty).
  perform public.save_contact('', '{"email": "check@example.com"}', own);
  perform public.save_contact(null, '{"phone": "+61 400 000 000"}', own);
  -- A grant of one concern is no grant of another.
  if public.can_contribute('music') then raise exception 'a communities grant edited music'; end if;
  -- Nor of the Library: every Library writer asks its grant, the shelves' included.
  refused := false;
  begin
    perform public.save_library_shelf('{"slug": "zz-check", "title": "Check"}');
  exception when raise_exception then refused := true;
  end;
  if not refused then raise exception 'a communities grant arranged the Library''s shelves'; end if;
  -- Someone who may already edit is told so.
  refused := false;
  begin
    perform public.request_contribution('communities', 'australia');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a request for what is granted was taken'; end if;
  -- They read their own grants and requests, and no one else's.
  select count(*) into n from public.contribution_grants;
  if n <> 1 then raise exception 'a contributor read % grants, not their own one', n; end if;

  -- A member asks for one community, and no more than that: not an area. A few at a time, and one
  -- they take back is withdrawn.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  refused := false;
  begin
    perform public.request_contribution('communities', 'australia');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member asked for an area'; end if;
  select count(*) into n from public.communities where id = 'zzdraft';
  if n <> 0 then raise exception 'a member read a draft they do not keep'; end if;
  kept := public.request_contribution('communities', 'community:zzaus', 'I run it');
  second := public.request_contribution('communities', 'community:zzusa', 'And this one');
  third := public.request_contribution('communities', 'community:zzdraft');
  refused := false;
  begin
    perform public.request_contribution('communities', 'community:zzfour');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a member opened a fourth request'; end if;
  perform public.withdraw_contribution_request(third);
  refused := false;
  begin
    perform public.withdraw_contribution_request(third);
  exception when no_data_found then refused := true;
  end;
  if not refused then raise exception 'a request was withdrawn twice'; end if;

  -- A developer hears of each request, approves one with a note and declines another.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  select count(*) into n from public.notification_messages where title = 'Permission request' and body like '% check is waiting.';
  if n <> 3 then raise exception 'a developer heard of % of 3 requests', n; end if;
  perform public.decide_contribution_request(kept, true, 'Welcome');
  perform public.decide_contribution_request(second, false, 'Not yet');
  select count(*) into n from public.contribution_grants where profile_id = member and scope = 'community:zzaus';
  if n <> 1 then raise exception 'an approved community was not granted'; end if;

  -- A contributor can hold both an area and an individual community; each keeps its own label.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.grant_contribution(contributor, 'communities', 'community:zzaus');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  select count(*) into n from public.member_directory() d
    where d.id = contributor and d.grants @> '[{"title":"Australia check","manages":true}]'::jsonb
      and d.grants @> '[{"title":"Communities, Australia","manages":false}]'::jsonb;
  if n <> 1 then raise exception 'the directory did not distinguish community and area grants'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.revoke_contribution(contributor, 'communities', 'community:zzaus');

  -- The member keeps that community and no other, nor moves it, and reads its people and places.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  perform public.save_community('zzaus', '{"description": "by its keeper"}');
  refused := false;
  begin
    perform public.save_community('zzusa', '{"description": "not kept"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a community grant changed another community'; end if;
  refused := false;
  begin
    perform public.save_community('zzaus', '{"area": "united_states"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a community grant moved its community'; end if;
  if public.can_contribute('communities', 'australia') then
    raise exception 'a community grant covered its area';
  end if;
  select count(*) into n from public.contacts where id in (own, shared);
  if n <> 2 then raise exception 'a keeper read % of their community''s 2 people', n; end if;
  perform public.save_contact('zzaus', '{"email": "keeper@example.com"}', own);
  refused := false;
  begin
    perform public.save_contact(null, '{"name": "Renamed"}', shared);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a keeper changed a person another community shares'; end if;
  -- Told of both decisions, in the decider's words.
  select count(*) into n from public.notification_messages
    where title = 'You can edit Australia check' and body = 'Welcome' and path = '/communities/zzaus';
  if n <> 1 then raise exception 'the approval was not told'; end if;
  select count(*) into n from public.notification_messages where body = 'Declined: Not yet';
  if n <> 1 then raise exception 'the decline was not told'; end if;
  -- Told the answer, never who gave it: no message of theirs names the decider.
  select count(*) into n from public.notification_messages where body like '% by %';
  if n <> 0 then raise exception 'a message named who decided'; end if;
  -- Every step on their record, and their access as their page lists it.
  select count(*) into n from public.contribution_history() h
    where h.kind in ('asked', 'withdrawn', 'approved', 'declined');
  if n <> 6 then raise exception 'the member''s record holds % of 6 steps', n; end if;
  select count(*) into n from public.contribution_access() a where a.community = 'zzaus';
  if n <> 1 then raise exception 'the member''s access did not list their community'; end if;
  refused := false;
  begin
    perform public.contribution_history(developer);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member read someone else''s record'; end if;

  -- A developer takes it back with a note; an admin grants it by hand; the member gives it up.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  perform public.revoke_contribution(member, 'communities', 'community:zzaus', 'Handed over', true);
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.grant_contribution(member, 'communities', 'community:zzaus');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  select count(*) into n from public.notification_messages where body = 'Handed over';
  if n <> 1 then raise exception 'the revoke was not told'; end if;
  perform public.leave_contribution('communities', 'community:zzaus');
  select count(*) into n from public.contribution_grants where profile_id = member;
  if n <> 0 then raise exception 'a grant given up stayed'; end if;
  select count(*) into n from public.contribution_history() h where h.kind in ('revoked', 'granted', 'left');
  if n <> 3 then raise exception 'the record holds % of the 3 later steps', n; end if;
  -- Manual changes are silent unless the person making them asks to tell the holder.
  select count(*) into n from public.notification_messages where body = 'Granted.';
  if n <> 0 then raise exception 'a silent grant sent a message'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.grant_contribution(member, 'communities', 'community:zzaus', true);
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  perform public.revoke_contribution(member, 'communities', 'community:zzaus');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  select count(*) into n from public.notification_messages where body = 'Granted.' and title = 'You manage Australia check';
  if n <> 1 then raise exception 'a requested grant message was not sent'; end if;
  select count(*) into n from public.notification_messages where body = 'Taken back.';
  if n <> 0 then raise exception 'a silent revoke sent a message'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.grant_contribution(member, 'communities', 'community:zzaus');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  perform public.revoke_contribution(member, 'communities', 'community:zzaus', '', true);
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  select count(*) into n from public.notification_messages where body = 'Taken back.' and title = 'You no longer manage Australia check';
  if n <> 1 then raise exception 'a requested revoke message was not sent'; end if;
  -- A suggestion: anyone signed in suggests a change, a developer hears of it and marks it made,
  -- and the person who sent it is told, never by whom; an empty one, or one of nothing shown, is
  -- refused, and no member decides one.
  fix := public.submit_suggestion('community', 'zzaus', 'The meeting moved to Saturday');
  refused := false;
  begin
    perform public.submit_suggestion('community', 'zzaus', '   ');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an empty suggestion was taken'; end if;
  refused := false;
  begin
    perform public.submit_suggestion('community', 'zzdraft', 'not shown');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a suggestion for a draft was taken'; end if;
  refused := false;
  begin
    perform public.decide_suggestion(fix, true);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member decided a suggestion'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  select count(*) into n from public.notification_messages where title = 'Suggestion';
  if n <> 1 then raise exception 'a developer heard of % of 1 suggestion', n; end if;
  perform public.decide_suggestion(fix, true);
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  select count(*) into n from public.notification_messages
    where title = 'Your suggestion for Australia check' and body = 'Made. Thank you.';
  if n <> 1 then raise exception 'the suggestion''s answer was not told'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);

  -- A request declined grants nothing.
  asked := public.request_contribution('music', '', 'tracks');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  perform public.decide_contribution_request(asked, false);
  select count(*) into n from public.contribution_grants where profile_id = contributor and concern = 'music';
  if n <> 0 then raise exception 'a declined request granted'; end if;
  -- A developer grants nothing by hand: that is an admin's.
  refused := false;
  begin
    perform public.grant_contribution(contributor, 'music');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer granted by hand'; end if;

  -- An admin grants a contributor and takes it back; a member is granted nothing.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.grant_contribution(contributor, 'quran-translations', 'english');
  refused := false;
  begin
    perform public.grant_contribution(member, 'music');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an admin granted a member'; end if;
  perform public.revoke_contribution(contributor, 'quran-translations', 'english');
  select count(*) into n from public.contribution_grants where profile_id = contributor and concern = 'quran-translations';
  if n <> 0 then raise exception 'a grant taken back stayed'; end if;

  -- Grants and open requests end with the role: a contributor made a member keeps none, a request
  -- of theirs is approved for no one, and made a contributor again they start with nothing.
  perform public.grant_contribution(contributor, 'quran-translations', 'english');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  asked := public.request_contribution('music', '', 'tracks again');
  execute 'reset role';
  insert into public.contribution_requests (profile_id, concern, scope, note)
    values (member, 'library', '', 'asked while a contributor');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  update public.profiles set role = 'member' where id = contributor;
  select count(*) into n from public.contribution_grants where profile_id = contributor;
  if n <> 0 then raise exception 'a demotion left % grants', n; end if;
  select count(*) into n from public.contribution_requests where profile_id = contributor and status = 'pending';
  if n <> 0 then raise exception 'a demotion left % open requests', n; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  select id into asked from public.contribution_requests where profile_id = member and status = 'pending';
  refused := false;
  begin
    perform public.decide_contribution_request(asked, true);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a member''s request was approved'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  update public.profiles set role = 'contributor' where id = contributor;
  select count(*) into n from public.contribution_grants where profile_id = contributor;
  if n <> 0 then raise exception 'a promotion brought back % grants', n; end if;
  execute 'set local role authenticated';

  -- No one writes the tables directly.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  refused := false;
  begin
    insert into public.contribution_grants (profile_id, concern) values (contributor, 'music');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a grant was written around the functions'; end if;

  -- Files follow the grants too: holding Australia's communities, the contributor adds, replaces
  -- and removes no recitation, track or Library file; granted music, they write music alone.
  if to_regclass('storage.objects') is null then
    raise notice 'Storage is not running here; the files part of the check is left out.';
    return;
  end if;
  execute 'reset role';
  -- Storage refuses a delete outside its own service; the check speaks as that service does.
  perform set_config('storage.allow_delete_query', 'true', true);
  insert into storage.objects (bucket_id, name) values
    ('quran-audio', 'zzcheck/1-1.mp3'), ('music', 'tracks/zzcheck/kept.mp3');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  foreach bucket in array array['quran-audio', 'music', 'library'] loop
    refused := false;
    begin
      insert into storage.objects (bucket_id, name) values (bucket, 'zzcheck/added.mp3');
    exception when insufficient_privilege then refused := true;
    end;
    if not refused then raise exception 'a contributor without a grant added a file to %', bucket; end if;
  end loop;
  update storage.objects set name = name where name in ('zzcheck/1-1.mp3', 'tracks/zzcheck/kept.mp3');
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a contributor without a grant replaced % files', n; end if;
  delete from storage.objects where name in ('zzcheck/1-1.mp3', 'tracks/zzcheck/kept.mp3');
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a contributor without a grant removed % files', n; end if;

  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  perform public.grant_contribution(contributor, 'music');
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  insert into storage.objects (bucket_id, name) values ('music', 'tracks/zzcheck/added.mp3');
  delete from storage.objects where name = 'tracks/zzcheck/kept.mp3';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'a contributor granted music removed % of 1 track files', n; end if;
  delete from storage.objects where name = 'zzcheck/1-1.mp3';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a music grant removed a recitation file'; end if;

  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  delete from storage.objects where name = 'zzcheck/1-1.mp3';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'a developer removed % of 1 recitation files', n; end if;

  -- Asking and withdrawing in turn ends: a day's requests are counted, the withdrawn with them.
  -- A note rewritten on an open request makes no new one, so the count never refuses it.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', asker), true);
  for turn in 1..6 loop
    asked := public.request_contribution('communities', 'community:zzfour');
    if turn < 6 then perform public.withdraw_contribution_request(asked); end if;
  end loop;
  if public.request_contribution('communities', 'community:zzfour', 'still waiting') <> asked then
    raise exception 'a note on an open request made a new one at the day''s count';
  end if;
  perform public.withdraw_contribution_request(asked);
  refused := false;
  begin
    perform public.request_contribution('communities', 'community:zzfour');
  exception when check_violation then refused := sqlerrm = 'too many requests today';
  end;
  if not refused then raise exception 'an account asked and withdrew without end'; end if;
  select count(*) into n from public.contribution_requests where profile_id = asker;
  if n <> 6 then raise exception 'the day''s count let % requests be made, not 6', n; end if;
end;
$$;

rollback;
