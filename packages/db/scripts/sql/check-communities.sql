-- Fails (raises) when the rights over the communities stop following the role: a member writes
-- nothing, whatever community they chose, and reads only what is published; a contributor adds,
-- edits, links, publishes and orders anything, and removes nothing altogether; a developer
-- removes; a community is a Submitter's to choose, a published one below contributor, and
-- removing your religion leaves it; an
-- admin changes no one ranked above them; and adding a community or a group refuses an id
-- already taken. A reader without a sign-in reads a contact's name through `short_name` alone, which
-- holds the name as kept. Everything is made for the
-- test and rolled back with it.
begin;

-- The areas and the kinds the check names, its own rows where a database holds none yet.
insert into public.community_areas (id, title, position, countries) values
  ('united_states', 'United States', 1, '{US}'), ('australia', 'Australia', 13, '{AU}')
on conflict (id) do nothing;
insert into public.community_meetup_kinds (id, title, position) values
  ('friday_prayer', 'Friday prayer', 1), ('gathering', 'Gathering', 2), ('event', 'Event', 3)
on conflict (id) do nothing;

insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000051', 'dallas@communities.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000052', 'admin@communities.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000053', 'board@communities.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000054', 'developer@communities.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000055', 'contributor@communities.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
insert into public.communities (id, name, published) values
  ('zzdal', 'Dallas check', false), ('zzbir', 'Birmingham check', true), ('zzhid', 'Hidden check', false),
  ('zzpub', 'Published check', true);
insert into public.online_communities (id, name, platform, url, community_id) values
  ('zzdalgroup', 'Dallas group check', 'discord', 'https://example.com', 'zzdal');
update public.profiles set religion = 'submitter', community_id = 'zzdal', display_name = 'Dallas Member'
  where id = '00000000-0000-4000-8000-000000000051';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000052';
update public.profiles set role = 'board' where id = '00000000-0000-4000-8000-000000000053';
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000054';
update public.profiles set role = 'contributor' where id = '00000000-0000-4000-8000-000000000055';
-- The contributor is granted the communities and the online groups whole (check-contributions
-- holds the grants themselves).
insert into public.contribution_grants (profile_id, concern) values
  ('00000000-0000-4000-8000-000000000055', 'communities'),
  ('00000000-0000-4000-8000-000000000055', 'online-communities');

do $$
declare
  member constant uuid := '00000000-0000-4000-8000-000000000051';
  admin constant uuid := '00000000-0000-4000-8000-000000000052';
  board constant uuid := '00000000-0000-4000-8000-000000000053';
  developer constant uuid := '00000000-0000-4000-8000-000000000054';
  contributor constant uuid := '00000000-0000-4000-8000-000000000055';
  theirs uuid;
  hidden uuid;
  their_place uuid;
  made uuid;
  n bigint;
  refused boolean;
  reserved text;
  bad text;
begin
  insert into public.contacts (name, phone) values ('Birmingham Person', '+44 20 7946 0958') returning id into theirs;
  insert into public.contacts (name) values ('Hidden Person') returning id into hidden;
  insert into public.locations (name) values ('Birmingham hall') returning id into their_place;
  insert into public.community_contacts (community_id, contact_id) values ('zzbir', theirs), ('zzhid', hidden);
  insert into public.community_locations (community_id, location_id) values ('zzbir', their_place);

  execute 'set local role authenticated';

  -- A member writes nothing, not even to the community they chose.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  refused := false;
  begin
    perform public.save_community('zzdal', '{"description": "by a member"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member changed their own community'; end if;
  refused := false;
  begin
    perform public.save_contact('zzdal', '{"name": "By a member"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member added a contact'; end if;
  refused := false;
  begin
    perform public.reorder_community_contacts('zzdal', array[]::uuid[]);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member ordered a community''s contacts'; end if;
  refused := false;
  begin
    perform public.community_history('zzdal');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member read a community''s changes'; end if;

  -- A member reads no contact as themselves, a published community's included: the public pages
  -- read those as the anonymous reader.
  select count(*) into n from public.contacts where id in (theirs, hidden);
  if n <> 0 then raise exception 'a member read % contacts as themselves', n; end if;

  -- A contributor keeps every community: adds, edits, links across, publishes and orders.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  perform public.save_community('zzcon', '{"name": "Contributor check"}', true);
  perform public.save_community('zzbir', '{"description": "kept", "published": false}');
  perform public.save_online_community('zzcongroup', '{"name": "Contributor group", "url": "https://discord.gg/check", "published": true}', true);
  perform public.reorder_online_communities(array['zzcongroup', 'zzdalgroup']);
  perform public.link_contact('zzdal', theirs);
  -- The contacts take the order given, and one linked after it comes last.
  made := public.save_contact('zzdal', '{"name": "Second Person"}');
  perform public.reorder_community_contacts('zzdal', array[made, theirs]);
  perform public.link_contact('zzdal', hidden);
  select count(*) into n from public.community_contacts where community_id = 'zzdal'
    and ((contact_id = made and position = 1) or (contact_id = theirs and position = 2)
      or (contact_id = hidden and position = 3));
  if n <> 3 then raise exception 'the contacts did not keep the order given'; end if;
  perform public.link_online_contact('zzdalgroup', theirs);
  perform public.link_location('zzdal', their_place);
  perform public.save_contact(null, '{"name": "Renamed Person"}', theirs);
  perform public.save_location(null, '{"notes": "kept"}', their_place);
  made := public.save_meetup('zzdal', '{"weekday": 5, "starts_at": "13:00"}');
  perform public.unlink_contact('zzdal', theirs);
  perform public.unlink_location('zzdal', their_place);
  perform public.community_history('zzhid');
  select count(*) into n from public.contacts where id = hidden;
  if n <> 1 then raise exception 'a contributor cannot read an unpublished community''s contact'; end if;

  -- The disclaimer is WikiSubmission's to lift: a contributor keeps a community but cannot.
  refused := false;
  begin
    perform public.set_community_disclaimer('physical', 'zzdal', false);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor lifted a community''s disclaimer'; end if;

  -- And removes nothing altogether.
  refused := false;
  begin
    perform public.remove_community('zzhid');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor removed a community'; end if;
  refused := false;
  begin
    perform public.remove_contact(hidden);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor removed a contact'; end if;
  refused := false;
  begin
    perform public.remove_location(their_place);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor removed a location'; end if;
  refused := false;
  begin
    perform public.remove_online_community('zzdalgroup');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor removed a group'; end if;

  -- Adding refuses an id already taken; saving without `fresh` changes it as before.
  refused := false;
  begin
    perform public.save_community('zzbir', '{"name": "Overwritten"}', true);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'adding a community overwrote one with the same id'; end if;
  refused := false;
  begin
    perform public.save_online_community('zzdalgroup', '{"name": "Overwritten"}', true);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'adding a group overwrote one with the same id'; end if;

  -- An open group is published only with a real link; one by invite needs none. A reserved
  -- address is no community's, and a gathering ends after it starts.
  refused := false;
  begin
    perform public.save_online_community('zzopen', '{"name": "Open check", "published": true}', true);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an open group was published with no link'; end if;
  perform public.save_online_community('zzinvite', '{"name": "Invite check", "access": "invite", "published": true}', true);
  refused := false;
  begin
    perform public.save_online_community('zzinvite', '{"access": "public"}');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a published group by invite opened with no link'; end if;
  -- A group's tags are kept trimmed, in order, and refused twice over.
  perform public.save_online_community('zzinvite', '{"tags": [" Persian ", "Weekly"]}');
  if (select tags from public.online_communities where id = 'zzinvite') <> array['Persian', 'Weekly'] then
    raise exception 'a group''s tags were not kept as given';
  end if;
  refused := false;
  begin
    perform public.save_online_community('zzinvite', '{"tags": ["Weekly", "weekly"]}');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a group kept the same tag twice'; end if;
  foreach reserved in array array['online', 'sitemap'] loop
    refused := false;
    begin
      perform public.save_community(reserved, '{"name": "Reserved check"}', true);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'a community took the reserved id %', reserved; end if;
  end loop;
  perform public.save_community('zzthirtytwocharactersofcheckidxx', '{"name": "Long check"}', true);
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"ends_at": "12:00"}', made);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a gathering ended before it started'; end if;

  -- A community gathers more than once: a second Friday prayer at noon stands beside the first,
  -- each row its own, with its own place.
  perform public.save_meetup('zzdal', '{"weekday": 5, "starts_at": "12:00"}');
  select count(*) into n from public.community_meetups where community_id = 'zzdal';
  if n <> 2 then raise exception 'a community could not keep two meetups'; end if;
  -- A dated event falls on its date's day, whatever day was given; the kind is one of the rows.
  made := public.save_meetup('zzdal', '{"kind": "event", "on_date": "2026-12-05", "weekday": 1, "starts_at": "18:00"}');
  select weekday into n from public.community_meetups where id = made;
  if n <> 6 then raise exception 'a dated meetup did not take its date''s day'; end if;
  perform public.remove_meetup(made);
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"kind": "picnic", "starts_at": "18:00"}');
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a meetup took a kind no row names'; end if;
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"kind": "friday_prayer", "weekday": 0, "starts_at": "18:00"}');
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a Friday prayer was set on a Sunday'; end if;
  -- A gathering is named, not typed: the kind an older app names it by is worked out from the
  -- name and the repeat, and its tags are kept trimmed, each once, in the order given.
  made := public.save_meetup('zzdal', '{"name": "  Jumu''ah  prayer ", "weekday": 5, "starts_at": "13:30", "tags": [" Open to all", "Farsi friendly", "open to all", ""]}');
  select count(*) into n from public.community_meetups
    where id = made and name = 'Jumu''ah prayer' and kind = 'friday_prayer' and repeat = 'weekly'
      and tags = array['Open to all', 'Farsi friendly'];
  if n <> 1 then raise exception 'a named weekly Friday gathering was not kept as the Friday prayer with its tags'; end if;
  -- Monthly on the first Saturday; the date of a single gathering is let go when it repeats.
  perform public.save_meetup('zzdal', '{"name": "Study circle", "repeat": "monthly", "nth": 1, "weekday": 6, "starts_at": "18:00"}', made);
  select count(*) into n from public.community_meetups
    where id = made and kind = 'gathering' and repeat = 'monthly' and nth = 1 and weekday = 6 and on_date is null;
  if n <> 1 then raise exception 'a monthly gathering did not keep its nth weekday'; end if;
  -- Every other week from a first date, whose day it takes; the nth is let go.
  perform public.save_meetup('zzdal', '{"repeat": "fortnightly", "from_date": "2026-11-17"}', made);
  select count(*) into n from public.community_meetups
    where id = made and repeat = 'fortnightly' and weekday = 2 and nth is null and from_date = '2026-11-17';
  if n <> 1 then raise exception 'an every-other-week gathering did not take its first date''s day'; end if;
  -- A single date: an event to an older app, on its date's day.
  perform public.save_meetup('zzdal', '{"name": "Eid dinner", "repeat": "once", "on_date": "2026-12-05"}', made);
  select count(*) into n from public.community_meetups
    where id = made and kind = 'event' and weekday = 6 and from_date is null;
  if n <> 1 then raise exception 'a single gathering was not an event on its date''s day'; end if;
  -- Every day, online, by the sun: a daily gathering named for a Friday is no Friday prayer, its
  -- link is kept, and a start counted from sunrise lets go of its end on the clock.
  perform public.save_meetup('zzdal', '{"name": "Friday and every day", "repeat": "daily", "weekday": 5, "starts_at": "05:30", "ends_at": "06:30", "url": " https://meet.example.org/room "}', made);
  select count(*) into n from public.community_meetups
    where id = made and kind = 'gathering' and repeat = 'daily' and on_date is null
      and url = 'https://meet.example.org/room' and ends_at = '06:30' and sun is null and sun_offset is null;
  if n <> 1 then raise exception 'a daily gathering online was not kept with its link'; end if;
  perform public.save_meetup('zzdal', '{"sun": "sunrise", "sun_offset": -60}', made);
  select count(*) into n from public.community_meetups
    where id = made and sun = 'sunrise' and sun_offset = -60 and ends_at is null and starts_at = '05:30';
  if n <> 1 then raise exception 'a start by the sun kept an end on the clock'; end if;
  -- An older client's save of the times leaves the sun's start standing, with no end.
  perform public.save_meetup('zzdal', '{"starts_at": "05:40", "ends_at": "06:40"}', made);
  select count(*) into n from public.community_meetups
    where id = made and sun = 'sunrise' and sun_offset = -60 and ends_at is null;
  if n <> 1 then raise exception 'a save of the times undid a start by the sun'; end if;
  -- The event alone is at the event; cleared, the minutes go with it and the link stays.
  perform public.save_meetup('zzdal', '{"sun": "sunset", "sun_offset": ""}', made);
  select sun_offset into n from public.community_meetups where id = made;
  if n is distinct from 0 then raise exception 'a start at sunset did not read as no minutes from it'; end if;
  perform public.save_meetup('zzdal', '{"sun": ""}', made);
  select count(*) into n from public.community_meetups
    where id = made and sun is null and sun_offset is null and url is not null;
  if n <> 1 then raise exception 'a start back on the clock kept the sun''s minutes'; end if;
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"url": "http://meet.example.org/room"}', made);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a gathering took a link that is not https'; end if;
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"sun": "noon", "sun_offset": 0}', made);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a gathering took an event of the sun that is neither sunrise nor sunset'; end if;
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"sun": "sunset", "sun_offset": 400}', made);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a gathering started more than six hours from the sun''s event'; end if;
  perform public.save_meetup('zzdal', '{"url": ""}', made);
  select count(*) into n from public.community_meetups where id = made and url is null;
  if n <> 1 then raise exception 'a link was not taken away'; end if;
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"repeat": "monthly"}', made);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a monthly gathering stood without its nth weekday'; end if;
  refused := false;
  begin
    perform public.save_meetup('zzdal', '{"tags": ["a", "b", "c", "d", "e", "f", "g", "h", "i"]}', made);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a gathering took more than eight tags'; end if;
  perform public.remove_meetup(made);
  -- Gatherings are dragged into order: a reorder numbers them from 1, and one added after
  -- takes the place after the last.
  perform public.reorder_community_meetups('zzdal', array(
    select m.id from public.community_meetups m where m.community_id = 'zzdal' order by m.starts_at desc));
  select count(*) into n from public.community_meetups m where m.community_id = 'zzdal' and m.position = 0;
  if n <> 0 then raise exception 'a reorder left a gathering unnumbered'; end if;
  made := public.save_meetup('zzdal', '{"name": "Study circle", "weekday": 3, "starts_at": "19:00"}');
  select count(*) into n from public.community_meetups m
    where m.id = made and m.position = (select max(position) from public.community_meetups where community_id = 'zzdal');
  if n <> 1 then raise exception 'a gathering added after a reorder did not come last'; end if;
  perform public.remove_meetup(made);
  -- A place keeps the ways to reach it, held to a contact's shapes.
  made := public.save_location('zzdal', '{"name": "Masjid", "website": "https://example.org", "email": "hi@example.org", "phone": "+1 310 555 0100", "instagram": "@masjid.la"}');
  select count(*) into n from public.locations where id = made and instagram = 'masjid.la' and website = 'https://example.org';
  if n <> 1 then raise exception 'a location did not keep the ways to reach it'; end if;
  refused := false;
  begin
    perform public.save_location('zzdal', '{"website": "javascript:alert(1)"}', made);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a location took a website that is not http'; end if;
  -- A community's area is one of the rows.
  refused := false;
  begin
    perform public.save_community('zzdal', '{"area": "atlantis"}');
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a community took an area no row names'; end if;
  -- And its vicinity is one of the rows, or none; the save takes it as it takes the area.
  refused := false;
  begin
    perform public.save_community('zzdal', '{"vicinity": "zz-nowhere"}');
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a community took a vicinity no row names'; end if;
  select count(*) into n from public.community_meetups where community_id = 'zzdal' and starts_at = '12:00';
  if n <> 1 then raise exception 'the noon meetup did not stay'; end if;
  select id into made from public.community_meetups where community_id = 'zzdal' and starts_at = '12:00';
  perform public.remove_meetup(made);
  select id into made from public.community_meetups where community_id = 'zzdal';

  -- A meetup goes as it came, by whoever keeps the community; a member takes none away.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  refused := false;
  begin
    perform public.remove_meetup(made);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member removed a meetup'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  perform public.remove_meetup(made);
  select count(*) into n from public.community_meetups where id = made;
  if n <> 0 then raise exception 'a removed meetup stayed'; end if;

  -- A vicinity is set from a community by name by whoever keeps it: a new name makes one, the
  -- same name from another community joins it whatever its case, and it goes with the last
  -- community to leave it; a member sets none.
  if public.set_community_vicinity('zzdal', '  Greater Dallas  ', 'zz-greater-dallas') <> 'zz-greater-dallas' then
    raise exception 'a new vicinity did not take its id';
  end if;
  if public.set_community_vicinity('zzbir', 'greater dallas', 'zz-other') <> 'zz-greater-dallas' then
    raise exception 'a name in use did not join its vicinity';
  end if;
  select count(*) into n from public.communities where id in ('zzdal', 'zzbir') and vicinity = 'zz-greater-dallas';
  if n <> 2 then raise exception 'a vicinity did not hold the communities that named it'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  refused := false;
  begin
    perform public.set_community_vicinity('zzdal', 'Member', 'zz-greater-member');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member set a vicinity'; end if;
  -- A vicinity's name and picture are kept by whoever keeps its communities; a member keeps
  -- neither, and a name another vicinity has is refused.
  refused := false;
  begin
    perform public.save_vicinity('zz-greater-dallas', '{"title": "Member"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member renamed a vicinity'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  perform public.save_vicinity('zz-greater-dallas', '{"title": "Greater Dallas Area", "image_url": "https://example.org/dallas.jpg"}');
  select count(*) into n from public.community_vicinities
    where id = 'zz-greater-dallas' and title = 'Greater Dallas Area' and image_url = 'https://example.org/dallas.jpg';
  if n <> 1 then raise exception 'a vicinity did not take its name and picture'; end if;
  refused := false;
  begin
    perform public.save_vicinity('zz-greater-dallas', '{"image_url": "http://example.org/x.jpg"}');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a vicinity took a picture not over https'; end if;
  perform public.set_community_vicinity('zzdal', '');
  select count(*) into n from public.community_vicinities where id = 'zz-greater-dallas';
  if n <> 1 then raise exception 'a vicinity went while a community still named it'; end if;
  perform public.set_community_vicinity('zzbir', 'Dallas Fort Worth', 'zz-dallas-fort-worth');
  select count(*) into n from public.community_vicinities where id in ('zz-greater-dallas', 'zz-dallas-fort-worth');
  if n <> 1 then raise exception 'a vicinity no community names stayed'; end if;
  perform public.set_community_vicinity('zzbir', '');
  select count(*) into n from public.community_vicinities where id like 'zz-%';
  if n <> 0 then raise exception 'the last community left and its vicinity stayed'; end if;

  -- A community's id is changed by a developer alone, and what names it follows: its meetups
  -- and links, and its own history; an id in use or one a community may not have is refused.
  refused := false;
  begin
    perform public.change_community_id('zzdal', 'zzdallas');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor changed a community''s id'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  select count(*) into n from public.community_contacts where community_id = 'zzdal';
  perform public.change_community_id('zzdal', 'zzdallas');
  if n <> (select count(*) from public.community_contacts where community_id = 'zzdallas') then
    raise exception 'a community''s contacts did not follow its id';
  end if;
  if exists (select 1 from public.communities where id = 'zzdal')
    or exists (select 1 from public.content_changes where table_name = 'communities' and row_key ->> 'id' = 'zzdal') then
    raise exception 'the old id stayed behind';
  end if;
  select count(*) into n from public.content_changes
    where table_name = 'communities' and row_key ->> 'id' = 'zzdallas' and column_name = 'id';
  if n <> 1 then raise exception 'an id change was logged % times', n; end if;
  refused := false;
  begin
    perform public.change_community_id('zzdallas', 'zzbir');
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took an id in use'; end if;
  refused := false;
  begin
    perform public.change_community_id('zzdallas', 'online');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a community took a reserved id'; end if;
  -- The old id stays as an alias, so its address goes on opening the community, and the id put
  -- back changes places with it.
  if not exists (select 1 from public.communities where id = 'zzdallas' and aliases = array['zzdal']) then
    raise exception 'a changed id was not kept as an alias';
  end if;
  perform public.change_community_id('zzdallas', 'zzdal');
  if not exists (select 1 from public.communities where id = 'zzdal' and aliases = array['zzdallas']) then
    raise exception 'an alias made the id did not change places with it';
  end if;
  -- An alias is added and taken off whole, logged as an edit; one that is another community's
  -- id or alias, the community's own id, held twice, or no id at all is refused, and no
  -- community takes another's alias as its id.
  perform public.set_community_aliases('zzdal', array['zzdallas', 'zzbigd']);
  select count(*) into n from public.content_changes
    where table_name = 'communities' and row_key ->> 'id' = 'zzdal' and column_name = 'aliases';
  if n <> 1 then raise exception 'an alias added was logged % times', n; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['zzbir']);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took another''s id as an alias'; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzbir', array['zzbigd']);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took another''s alias'; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['zzdal']);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took its own id as an alias'; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['zzbigd', 'zzbigd']);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community held an alias twice'; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['Big-D']);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a community took an alias that is no id'; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['online']);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a community took a reserved alias'; end if;
  refused := false;
  begin
    perform public.change_community_id('zzbir', 'zzbigd');
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took another''s alias as its id'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['zzbigd']);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a contributor set a community''s aliases'; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  -- An id may be the name in full, its words joined by single hyphens; none is both a
  -- community's and a vicinity's, whichever came first.
  perform public.set_community_aliases('zzdal', array['zz-north-dallas']);
  perform public.change_community_id('zzdal', 'zz-north-dallas');
  perform public.change_community_id('zz-north-dallas', 'zzdal');
  foreach bad in array array['zz--dallas', 'zz-dallas-', '-zz', 'zz-' || repeat('a', 30)] loop
    refused := false;
    begin
      perform public.set_community_aliases('zzdal', array[bad]);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'a community took an id of the wrong shape: %', bad; end if;
    refused := false;
    begin
      perform public.change_community_id('zzdal', bad);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'a community''s id took the wrong shape: %', bad; end if;
  end loop;
  refused := false;
  begin
    perform public.set_community_vicinity('zzbir', 'North Dallas', 'zz-north-dallas');
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a vicinity took a community''s other id'; end if;
  perform public.set_community_vicinity('zzbir', 'South Dallas', 'zz-south-dallas');
  refused := false;
  begin
    perform public.change_community_id('zzdal', 'zz-south-dallas');
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took a vicinity''s id'; end if;
  refused := false;
  begin
    perform public.set_community_aliases('zzdal', array['zz-south-dallas']);
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a community took a vicinity''s id as an alias'; end if;
  perform public.set_community_vicinity('zzbir', '');
  perform public.set_community_aliases('zzdal', '{}');

  -- A developer removes.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer), true);
  perform public.remove_online_community('zzcongroup');
  perform public.remove_community('zzcon');

  -- An admin changes no one ranked above them, and still themselves and those below.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  -- An admin lifts a disclaimer and puts it back, on a place and on a group.
  perform public.set_community_disclaimer('physical', 'zzdal', false);
  perform public.set_community_disclaimer('online', 'zzdalgroup', false);
  select count(*) into n from public.communities where id = 'zzdal' and not disclaimer;
  if n <> 1 then raise exception 'an admin did not lift a community''s disclaimer'; end if;
  perform public.set_community_disclaimer('physical', 'zzdal', true);
  select count(*) into n from public.communities where id = 'zzdal' and disclaimer;
  if n <> 1 then raise exception 'an admin did not put a community''s disclaimer back'; end if;
  refused := false;
  begin
    perform public.set_member(board, '{"bio": "changed by an admin"}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'an admin changed a board member'; end if;
  perform public.set_member(admin, '{"bio": "their own"}');
  perform public.set_member(member, '{"bio": "below them"}');

  -- A community is a Submitter's to choose.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin), true);
  refused := false;
  begin
    perform public.set_member(admin, '{"community_id": "zzdal"}');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'someone not a Submitter chose a community'; end if;

  -- Below contributor, a community is one that is published, so choosing it never opens a hidden
  -- one; a published one is theirs to choose.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  refused := false;
  begin
    perform public.set_member(member, '{"community_id": "zzhid"}');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a member chose an unpublished community'; end if;
  -- Their own community, though unpublished, stays theirs to keep.
  perform public.set_member(member, '{"community_id": "zzdal"}');
  perform public.set_member(member, '{"community_id": "zzpub"}');

  -- Removing your religion leaves your community with it.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member), true);
  perform public.remove_religion();
  execute 'reset role';
  if exists (
    select 1 from public.profiles
    where id = member and (religion is not null or religion_given_at is not null or community_id is not null)
  ) then
    raise exception 'removing a religion kept it or its community';
  end if;
  execute 'set local role authenticated';

  execute 'reset role';
  raise notice 'a member writes nothing, a contributor keeps every community, a developer removes, and ranks and ids hold';
end
$$;

-- A reader without a sign-in reads a contact's name through `short_name`, the column every
-- shipped build of the app asks for, and it holds the name as it is kept, whole.
do $$
declare
  made uuid;
begin
  if not has_column_privilege('anon', 'public.contacts', 'short_name', 'SELECT') then
    raise exception 'anon cannot read a contact''s name';
  end if;
  insert into public.contacts (name) values ('Mohamed Sadiq Check') returning id into made;
  if (select short_name from public.contacts where id = made) is distinct from 'Mohamed Sadiq Check' then
    raise exception 'a contact''s name is not shown whole';
  end if;
  delete from public.contacts where id = made;
end
$$;

-- An area holding communities stays, and so does a kind with meetups.
do $$
declare refused boolean := false;
begin
  update public.communities set area = 'australia' where id = 'zzpub';
  insert into public.community_meetups (community_id, kind, weekday, starts_at)
  values ('zzpub', 'friday_prayer', 5, '13:00');
  begin
    delete from public.community_areas where id = 'australia';
  exception when others then refused := true;
  end;
  if not refused then raise exception 'an area in use was removed'; end if;
  refused := false;
  begin
    delete from public.community_meetup_kinds where id = 'friday_prayer';
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a kind in use was removed'; end if;
  -- Nor renamed under what names it; a title changes freely.
  refused := false;
  begin
    update public.community_areas set id = 'oceania' where id = 'australia';
  exception when others then refused := true;
  end;
  if not refused then raise exception 'an area in use was renamed'; end if;
  refused := false;
  begin
    update public.community_meetup_kinds set id = 'jumuah' where id = 'friday_prayer';
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a kind in use was renamed'; end if;
  update public.community_areas set title = 'Australia and Oceania' where id = 'australia';
end $$;

-- A vicinity: always named with a hyphen, which a shipped build of the app knows it by; held, with
-- its id, while a community names it; its title free to change.
do $$
declare
  refused boolean := false;
begin
  begin
    insert into public.community_vicinities (id, title) values ('zzgreater', 'Greater Check');
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a vicinity took an id with no hyphen'; end if;
  insert into public.community_vicinities (id, title) values ('zz-greater-check', 'Greater Check');
  update public.communities set vicinity = 'zz-greater-check' where id = 'zzpub';
  refused := false;
  begin
    delete from public.community_vicinities where id = 'zz-greater-check';
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a vicinity in use was removed'; end if;
  refused := false;
  begin
    update public.community_vicinities set id = 'zz-greater-other' where id = 'zz-greater-check';
  exception when others then refused := true;
  end;
  if not refused then raise exception 'a vicinity in use was renamed'; end if;
  update public.community_vicinities set title = 'Greater Check Area' where id = 'zz-greater-check';
  update public.communities set vicinity = '' where id = 'zzpub';
  delete from public.community_vicinities where id = 'zz-greater-check';
end $$;
-- Taking an edit back is one decision: it goes back while the edit stands, and once another
-- contributor has changed the field since, it is refused and nothing is written.
do $$
declare
  contributor constant uuid := '00000000-0000-4000-8000-000000000055';
  refused boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor), true);
  perform public.save_community('zzpub', '{"description": "first edit"}');
  -- Undoing the first edit while it stands.
  perform public.revert_community_edit('communities', '{"id": "zzpub"}', '{"description": "first edit"}',
    'save_community', '{"p_id": "zzpub", "p_patch": {"description": "before"}}');
  if (select description from public.communities where id = 'zzpub') <> 'before' then
    raise exception 'an edit that still stood was not taken back';
  end if;
  -- Another contributor changes the field; the undo of the first edit is refused.
  perform public.save_community('zzpub', '{"description": "second edit"}');
  refused := false;
  begin
    perform public.revert_community_edit('communities', '{"id": "zzpub"}', '{"description": "before"}',
      'save_community', '{"p_id": "zzpub", "p_patch": {"description": "first edit"}}');
  exception when serialization_failure then refused := true;
  end;
  if not refused or (select description from public.communities where id = 'zzpub') <> 'second edit' then
    raise exception 'an undo wrote over a change made since';
  end if;
  -- Nothing but an edit that goes back, and no one signed out.
  refused := false;
  begin
    perform public.revert_community_edit('profiles', '{"id": "x"}', '{}', 'save_community', '{}');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'revert_community_edit took a table that is no community''s'; end if;
  execute 'reset role';
end $$;
rollback;
