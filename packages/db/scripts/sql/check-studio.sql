begin;
insert into auth.users (id,email,aud,role,instance_id)
  select id, id::text || '@studio.check.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000'
  from unnest(array['00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000093','00000000-0000-4000-8000-000000000094']::uuid[]) id;
update public.profiles set role = 'contributor' where id in ('00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000093');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000094';
do $$
declare
  member constant uuid := '00000000-0000-4000-8000-000000000091';
  editor constant uuid := '00000000-0000-4000-8000-000000000092';
  other_editor constant uuid := '00000000-0000-4000-8000-000000000093';
  admin constant uuid := '00000000-0000-4000-8000-000000000094';
  asset uuid;
  other text;
  second uuid;
  held uuid;
  empty uuid;
  gone uuid;
  clips uuid;
  theirs uuid;
  stamp timestamptz;
  -- `asset` under a name no column has.
  check_asset uuid;
begin
  -- Who uploaded a file is an account, which no guest reads, nor who keeps a collection.
  if has_column_privilege('anon','public.studio_assets','uploaded_by','select')
    or has_column_privilege('anon','public.studio_albums','owner','select')
    then raise exception 'Guest reads an uploader'; end if;
  -- Pages are addressed by the code, so a guest reads it.
  if not has_column_privilege('anon','public.studio_assets','code','select')
    or not has_column_privilege('anon','public.studio_albums','code','select')
    then raise exception 'Guest reads no code'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  begin
    perform public.start_studio_album('footage','Check clips');
    raise exception 'Unassigned editor wrote';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',admin,'role','authenticated')::text,true);
  perform public.grant_contribution(editor,'studio');
  perform public.grant_contribution(other_editor,'studio');
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  clips := public.start_studio_album('footage','Check clips');
  if (select sort_by from public.studio_albums where id=clips) <> 'newest' then raise exception 'Unexpected order'; end if;
  perform public.sort_studio_album(clips,'name');
  perform public.order_studio_shelves(array['photo','footage','graphic','music','sound','template','community','archives']);
  begin
    perform public.order_studio_shelves(array['photo','photo','graphic','music','sound','template','community','archives']);
    raise exception 'Repeated category';
  exception when check_violation then null; end;
  begin
    perform public.sort_studio_album(clips,'unknown');
    raise exception 'Unknown order';
  exception when check_violation then null; end;
  asset := public.start_studio_asset(clips,'sea.mp4',100,'footage','Sea');
  check_asset := asset;
  if (select code from public.studio_assets where id = asset) !~ '^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}$'
    or (select code from public.studio_albums where id = clips) !~ '^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}$'
    then raise exception 'No short code'; end if;
  begin
    perform public.start_studio_asset(clips,'sea.png',100,'photo','Sea');
    raise exception 'A photo went in a footage collection';
  exception when check_violation then null; end;
  if (select terms from public.studio_assets where id = asset) <> 'Free to use with credit'
    then raise exception 'A new file has no terms'; end if;
  select updated_at into strict stamp from public.studio_assets where id = asset;
  begin
    perform public.save_studio_asset(asset,stamp,'Sea','footage','Live action','Surf','A','Camera',false,
      'captured','original','Own work',array['Ocean'],'{}','{}','{}','{}','review',clips);
    raise exception 'Incomplete upload reached review';
  exception when check_violation then null; end;
  if to_regclass('storage.objects') is null then return; end if;
  if exists (select from storage.buckets where id='studio' and public) then raise exception 'Public bucket'; end if;
  begin
    insert into storage.objects(bucket_id,name) values ('studio','unknown');
    raise exception 'Unreserved file';
  exception when insufficient_privilege then null; end;
  insert into storage.objects(bucket_id,name,metadata) values ('studio',asset::text,'{"size":100,"mimetype":"video/mp4"}');
  perform public.finish_studio_asset(asset);
  select updated_at into strict stamp from public.studio_assets where id = asset;
  -- A still is kept beside its file, and looking at a file does not make it newer.
  begin
    perform public.show_studio_asset(asset,1920,1080,true);
    raise exception 'A still was said to be there';
  exception when no_data_found then null; end;
  insert into storage.objects(bucket_id,name,metadata) values ('studio',asset::text || '/still','{"size":9,"mimetype":"image/jpeg"}');
  perform public.show_studio_asset(asset,1920,1080,true);
  if (select (width,height,still,updated_at) from public.studio_assets where id = asset) is distinct from (1920,1080,true,stamp)
    then raise exception 'A still changed more than itself'; end if;
  update storage.objects set metadata = '{"size":12,"mimetype":"image/jpeg"}'
    where bucket_id='studio' and name=asset::text || '/still';
  if not found then raise exception 'Could not replace a thumbnail'; end if;
  update storage.objects set metadata = '{}' where bucket_id='studio' and name=asset::text;
  if found then raise exception 'An editor replaced an original'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  update storage.objects set metadata = '{}' where bucket_id='studio' and name=asset::text || '/still';
  if found then raise exception 'An editor replaced another thumbnail'; end if;
  begin
    perform public.sort_studio_album(clips,'oldest');
    raise exception 'Changed someone else''s collection order';
  exception when insufficient_privilege then null; end;
  begin
    perform public.show_studio_asset(asset,1,1,false);
    raise exception 'An editor changed the still of another''s file';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects(bucket_id,name) values ('studio',asset::text || '/other');
    raise exception 'A file was kept under another name';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  perform public.save_studio_asset(asset,stamp,'Sea','footage','Live action','Surf','A','Camera',false,
    'captured','original','Own work',array['Ocean'],'{}','{}','{}','{"Movement":"Pan"}','review',clips);
  if not exists (select from public.studio_assets where id = asset and state = 'review' and subjects = array['Ocean'])
    then raise exception 'Review not saved'; end if;
  if not exists (select from public.studio_files(array['review'], 'footage', 'oce', 'ocean') where id=asset) or
     not exists (select from public.studio_tags() where category='subjects' and lower(label)='ocean')
     then raise exception 'Tag lookup failed'; end if;
  begin
    perform public.save_studio_asset(asset,stamp - interval '1 second','Old','footage','','','','',false,
      '','pending','','{}','{}','{}','{}','{}','draft',clips);
    raise exception 'Stale edit succeeded';
  exception when serialization_failure then null; end;
  -- A file is live on its name and its sentence, without tags, a description or how it was made, but not without terms.
  perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
    'Sea','footage','Live action','','A','Camera',false,'','original','Own work','{}','{}','{}','{}','{}','review',clips);
  begin
    perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
      'Sea','footage','Live action','','A','Camera',false,'captured','original','','{}','{}','{}','{}','{}','review',clips);
    raise exception 'A file without terms went live';
  exception when check_violation then null; end;
  -- A community share is held to its credit alone, and to that much.
  held := public.start_studio_album('community', 'Check album');
  begin
    perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
      'Sea','community','','','','',false,'','pending','','{}','{}','{}','{}','{}','review',held);
    raise exception 'Uncredited share went live';
  exception when check_violation then null; end;
  perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
    'Sea','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review',held);
  -- Two files of one album fold to one row, led by the lower number. A category has one of a name.
  begin
    perform public.start_studio_album('community', ' check ALBUM ');
    raise exception 'One name made two albums';
  exception when unique_violation then null; end;
  -- Another category keeps its own of that name, and an empty one can go.
  empty := public.start_studio_album('photo', 'Check album');
  perform public.remove_studio_album(empty);
  if exists (select from public.studio_albums where id = empty) then raise exception 'An empty album stayed'; end if;
  second := public.start_studio_asset(held,'sea-1.mp4',100,'community','Sea one');
  insert into storage.objects(bucket_id,name,metadata) values ('studio',second::text,'{"size":100,"mimetype":"video/mp4"}');
  perform public.finish_studio_asset(second);
  perform public.save_studio_asset(second,(select updated_at from public.studio_assets where id = second),
    'Sea one','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review',held,1,'Line');
  perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
    'Sea','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review',held,2,'Line');
  begin
    perform public.remove_studio_album(held);
    raise exception 'An album with files was removed';
  exception when foreign_key_violation then null; end;
  -- A live file is not removed, nor its record while the file is kept, nor by anyone without the grant.
  begin
    perform public.remove_studio_asset(asset);
    raise exception 'A live file was removed';
  exception when object_not_in_prerequisite_state then null; end;
  perform set_config('storage.allow_delete_query','true',true);
  delete from storage.objects where bucket_id = 'studio' and name = asset::text;
  if not exists (select from storage.objects where bucket_id = 'studio' and name = asset::text)
    then raise exception 'The file of a live record was removed'; end if;
  gone := public.start_studio_asset(held,'gone.mp4',100,'community','Gone');
  insert into storage.objects(bucket_id,name,metadata) values ('studio',gone::text,'{"size":100,"mimetype":"video/mp4"}');
  begin
    perform public.remove_studio_asset(gone);
    raise exception 'A record went before its file';
  exception when foreign_key_violation then null; end;
  -- A closed album is its keeper's alone. An open one takes another's file, which is theirs to
  -- change and the keeper's too, and starts on the album's terms but not on its credit.
  perform public.save_studio_album(held,'Check album',false,'B','','pending','Ask first');
  if (select credit from public.studio_assets where id = second) <> 'A' or
    (select credit from public.studio_assets where id = gone) is distinct from 'B'
    then raise exception 'A collection''s credit reached the wrong files'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  begin
    perform public.start_studio_asset(held,'wave.mp4',100,'community','Wave');
    raise exception 'A closed album took a file';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_studio_album(held,'Mine',true,'','','pending','');
    raise exception 'Another took over an album';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_studio_asset(second,(select updated_at from public.studio_assets where id = second),
      'Mine','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review',held);
    raise exception 'Another changed a file';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'studio' and name = gone::text;
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  if not exists (select from storage.objects where bucket_id = 'studio' and name = gone::text)
    then raise exception 'Another removed a file'; end if;
  perform public.save_studio_album(held,'Check album',true,'B','','pending','Ask first');
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  theirs := public.start_studio_asset(held,'wave.mp4',100,'community','Wave');
  if (select terms <> 'Ask first' or credit <> '' from public.studio_assets where id = theirs)
    then raise exception 'A file started on the wrong words'; end if;
  if (select adds and not keeps and not mine from public.studio_collections() where id = held) is not true
    then raise exception 'An open album is not said to be'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  -- The AI label is the keeper's to turn on, and a save that does not speak of it leaves it be.
  if (select ai_label from public.studio_collections() where id = held) is not false
    then raise exception 'A collection was labeled unasked'; end if;
  perform public.save_studio_album(held,'Check album',true,'B','','pending','Ask first',true);
  perform public.save_studio_album(held,'Check album',true,'B','','pending','Ask first');
  if (select ai_label from public.studio_collections() where id = held) is not true
    then raise exception 'A collection lost its label'; end if;
  -- What a collection is, who took part and where to read more: its keeper's to say, and optional.
  perform public.describe_studio_album(held,' About it ',array[' Ann ','Bo'],'https://example.org/more');
  if not exists (select from public.studio_albums where id = held and about = 'About it'
      and contributors = array['Ann','Bo'] and link = 'https://example.org/more')
    then raise exception 'A collection was not described'; end if;
  foreach other in array array['http://example.org','javascript:alert(1)','https://nowhere'] loop
    begin
      perform public.describe_studio_album(held,'','{}',other);
      raise exception 'A collection took the link %', other;
    exception when check_violation then null; end;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  begin
    perform public.stand_studio_album(held,array[asset],false);
    raise exception 'Another unlisted a collection';
  exception when insufficient_privilege then null; end;
  begin
    perform public.describe_studio_album(held,'Mine','{}','');
    raise exception 'Another described a collection';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  -- Said of the album, new terms reach the file that had its old ones, and its credit does not.
  perform public.save_studio_album(held,'Check album',true,'C','','pending','Free');
  if (select terms <> 'Free' or credit <> '' from public.studio_assets where id = theirs)
    then raise exception 'A collection does not speak for its files'; end if;
  perform public.remove_studio_asset(theirs);
  perform set_config('request.jwt.claims', json_build_object('sub',member,'role','authenticated')::text,true);
  delete from storage.objects where bucket_id = 'studio' and name = gone::text;
  begin
    perform public.remove_studio_asset(gone);
    raise exception 'A member removed a file';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  if not exists (select from storage.objects where bucket_id = 'studio' and name = gone::text)
    then raise exception 'A member removed the file itself'; end if;
  delete from storage.objects where bucket_id = 'studio' and name = gone::text;
  perform public.remove_studio_asset(gone);
  if exists (select from public.studio_assets where id = gone) then raise exception 'A removed file stayed'; end if;
  begin
    perform public.stand_studio_album(held,array[second,gone],false);
    raise exception 'A stale selection succeeded';
  exception when serialization_failure then null; end;
  perform public.stand_studio_album(held,array[asset,second],false);
  if exists (select from public.studio_assets where album=held and state='review')
    then raise exception 'Collection still live'; end if;
  perform public.stand_studio_album(held,array[asset,second],true);
  perform public.sort_studio_album(held,'name');
  if (select f.firsts from public.studio_fold(array['review'],'community','check album') f)
     is distinct from array[asset,second] then raise exception 'Name order differs'; end if;
  perform public.sort_studio_album(held,'custom');
  if (select f.firsts[1] <> second or f.pieces <> 2 or f.firsts <> array[second,asset]
      from public.studio_fold(array['review'], 'community', 'check album') f)
    then raise exception 'An album does not fold'; end if;
  -- What is featured leads by its date until an order is set by hand, and one featured after leads too.
  perform public.feature_in_studio(asset, true, null, now() - interval '3 days');
  perform public.feature_in_studio(held, true, null, now() - interval '2 days');
  perform public.feature_in_studio(held, true);
  if (select array_agg(coalesce(f.asset, f.album) order by f.place nulls first, f.featured_at desc)
      from public.studio_featured f where f.asset = check_asset or f.album = held)
    is distinct from array[held, asset] then raise exception 'Featured is not in order of date'; end if;
  perform public.order_studio_featured(array(select f.id from public.studio_featured f
    where f.asset = check_asset or f.album = held order by f.featured_at));
  if (select f.place from public.studio_featured f where f.asset = check_asset) is distinct from 1
    or (select f.place from public.studio_featured f where f.album = held) is distinct from 2
    then raise exception 'Featured is not in the order set'; end if;
  perform public.feature_in_studio(second, true);
  if (select f.place from public.studio_featured f where f.asset = second) is not null
    then raise exception 'One newly featured has a place already'; end if;
  perform public.feature_in_studio(second, false);
  if exists (select from public.studio_featured f where f.asset = second)
    then raise exception 'Still featured'; end if;
  perform public.order_studio_featured('{}');
  if exists (select from public.studio_featured f where f.place is not null)
    then raise exception 'The order by hand stayed'; end if;
  begin
    perform public.feature_in_studio(gen_random_uuid(), true);
    raise exception 'Featured what is not live';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',member,'role','authenticated')::text,true);
  begin
    perform public.feature_in_studio(second, true);
    raise exception 'A member featured';
  exception when insufficient_privilege then null; end;
  begin
    perform public.order_studio_featured('{}');
    raise exception 'A member set the order';
  exception when insufficient_privilege then null; end;
  if exists (select from public.studio_collections()) then raise exception 'Member read collections'; end if;
  if exists (select from public.studio_assets where id = asset) or
    exists (select from storage.objects where bucket_id='studio' and name=asset::text)
    then raise exception 'Member read Studio'; end if;
  -- A guest reads a live file and its record, and neither once it is a draft or put away.
  execute 'set local role anon';
  if (select shelves[1] from public.studio_order where id='studio') is distinct from 'photo'
    or (select sort_by from public.studio_albums where id=held) is distinct from 'custom'
    then raise exception 'Public order differs'; end if;
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if not exists (select id from public.studio_assets where id = asset) or
    (select count(*) from storage.objects where bucket_id='studio' and name in (asset::text, asset::text || '/still')) <> 2
    then raise exception 'Guest cannot read a live file'; end if;
  if (select count(*) from public.studio_fold(array['review','draft'], null, 'check album') where pieces = 2) <> 1
    or not exists (select from public.studio_albums where id = held) then raise exception 'Guest cannot read a live album'; end if;
  if (select count(*) from public.studio_featured f where f.asset = check_asset or f.album = held) <> 2
    then raise exception 'Guest cannot read what is featured'; end if;
  begin
    perform public.start_studio_album('photo', 'Guest album');
    raise exception 'Guest made an album';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  update public.studio_assets set state = 'draft' where id = asset;
  execute 'set local role anon';
  if exists (select id from public.studio_assets where id = asset) or
    exists (select from storage.objects where bucket_id='studio' and split_part(name,'/',1)=asset::text)
    then raise exception 'Guest read an unlisted file'; end if;
  if (select pieces from public.studio_fold(array['review','draft'], null, 'check album')) <> 1
    then raise exception 'Guest counted an unlisted file'; end if;
  -- With nothing live in it, the album is no guest's to read either.
  execute 'reset role';
  update public.studio_assets set state = 'draft' where id = second;
  execute 'set local role anon';
  if exists (select from public.studio_albums where id = held) then raise exception 'Guest read an album of drafts'; end if;
  if exists (select from public.studio_featured f where f.asset = check_asset or f.album = held)
    then raise exception 'Guest learned of drafts that were featured'; end if;
end $$;
-- Who may add to a collection: its keeper, all who edit in Studio, or those its keeper invites,
-- and a developer or above whichever it is.
reset role;
update public.profiles set display_name = 'Check Guest Editor' where id = '00000000-0000-4000-8000-000000000093';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000000093';
do $$
declare
  plain constant uuid := '00000000-0000-4000-8000-000000000091';
  editor constant uuid := '00000000-0000-4000-8000-000000000092';
  other_editor constant uuid := '00000000-0000-4000-8000-000000000093';
  admin constant uuid := '00000000-0000-4000-8000-000000000094';
  invites uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  invites := public.start_studio_album('footage', 'Check invites');
  if not exists (select from public.studio_invitees(invites) i where i.member = other_editor and not i.invited)
    or exists (select from public.studio_invitees(invites) i where i.member = any(array[plain, editor, admin]))
    then raise exception 'Wrong people offered an invitation'; end if;
  begin
    perform public.set_studio_invite(invites, plain, true);
    raise exception 'Invited someone with no Studio editing';
  exception when check_violation then null; end;
  perform public.set_studio_access(invites, 'invited');
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  begin
    perform public.start_studio_asset(invites, 'a.mp4', 100, 'footage', 'A');
    raise exception 'Added without an invitation';
  exception when insufficient_privilege then null; end;
  begin
    perform public.set_studio_invite(invites, other_editor, true);
    raise exception 'Invited themself';
  exception when insufficient_privilege then null; end;
  if exists (select from public.studio_invitees(invites)) then raise exception 'Read another''s invitations'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  perform public.set_studio_invite(invites, other_editor, true);
  if not exists (select from public.collaborators_of('studio_album', invites::text) c
      where c.member = other_editor and c.name = 'Check Guest Editor' and c.email is null)
    then raise exception 'One invited is not a collaborator, or shows their address'; end if;
  -- Their address typed as well is the same person.
  perform public.add_collaborators('studio_album', invites::text, array[other_editor::text || '@studio.check.local']);
  if (select count(*) from public.collaborators_of('studio_album', invites::text)) <> 1
    then raise exception 'One person is listed twice'; end if;
  perform public.add_collaborators('studio_album', invites::text, array[' Someone@Example.org ', 'someone@example.org']);
  if (select count(*) from public.collaborators_of('studio_album', invites::text) c
      where c.email = 'someone@example.org' and c.name is null) <> 1
    then raise exception 'An address with no account is not kept once, as pending'; end if;
  begin
    perform public.add_collaborators('studio_album', invites::text, array['not an address']);
    raise exception 'Kept what is no address';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  if not (select c.adds and c.invited from public.studio_collections() c where c.id = invites)
    then raise exception 'One invited cannot add'; end if;
  if exists (select from public.collaborators_of('studio_album', invites::text)) then raise exception 'Read another''s addresses'; end if;
  begin
    perform public.add_collaborators('studio_album', invites::text, array['mine@example.org']);
    raise exception 'Named a collaborator on another''s collection';
  exception when insufficient_privilege then null; end;
  perform public.start_studio_asset(invites, 'b.mp4', 100, 'footage', 'B');
  -- Closed, the invitation is kept and opens nothing.
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  perform public.set_studio_access(invites, 'closed');
  perform set_config('request.jwt.claims', json_build_object('sub',other_editor,'role','authenticated')::text,true);
  begin
    perform public.start_studio_asset(invites, 'c.mp4', 100, 'footage', 'C');
    raise exception 'Added to a closed collection';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',admin,'role','authenticated')::text,true);
  perform public.start_studio_asset(invites, 'd.mp4', 100, 'footage', 'D');
  -- A kind nobody has named is nobody's.
  begin
    perform public.add_collaborators('unknown', invites::text, array['mine@example.org']);
    raise exception 'Wrote to a kind of nothing';
  exception when insufficient_privilege then null; end;
  -- A guest reads names of accounts on an open collection, and never an address.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '', true);
  if exists (select from public.public_collaborators('studio_album', invites::text))
    then raise exception 'Guest read the people of drafts'; end if;
  execute 'reset role';
  update public.studio_assets set state = 'review', mime = 'video/mp4', kind = 'Clip', credit = 'A',
    source = 'B', origin = 'captured', rights = 'original', terms = 'Ask before using'
    where album = invites;
  execute 'set local role anon';
  if (select array_agg(name) from public.public_collaborators('studio_album', invites::text))
      is distinct from array['Check Guest Editor']
    then raise exception 'Guest misreads a collection''s people'; end if;
  if has_table_privilege('anon', 'public.collaborators', 'select')
    or has_table_privilege('authenticated', 'public.collaborators', 'select')
    or has_function_privilege('anon', 'public.collaborators_of(text, text)', 'execute')
    then raise exception 'Addresses are readable'; end if;
  execute 'reset role';
  -- A deleted account takes both its own rows and its typed address.
  insert into public.collaborators (kind, subject, email)
    values ('studio_album', 'check', other_editor::text || '@studio.check.local');
  delete from public.profiles where id = other_editor;
  if exists (select from public.collaborators
      where member = other_editor or email = other_editor::text || '@studio.check.local')
    then raise exception 'A deleted account stays a collaborator'; end if;
end $$;
rollback;
