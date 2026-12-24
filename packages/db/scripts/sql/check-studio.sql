begin;
insert into auth.users (id,email,aud,role,instance_id)
  select id, id::text || '@studio.check.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000'
  from unnest(array['00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000094']::uuid[]) id;
update public.profiles set role = 'contributor' where id = '00000000-0000-4000-8000-000000000092';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000094';
do $$
declare
  member constant uuid := '00000000-0000-4000-8000-000000000091';
  editor constant uuid := '00000000-0000-4000-8000-000000000092';
  admin constant uuid := '00000000-0000-4000-8000-000000000094';
  asset uuid;
  other text;
  second uuid;
  held uuid;
  stamp timestamptz;
begin
  -- Who uploaded a file is an account, which no guest reads.
  if has_column_privilege('anon','public.studio_assets','uploaded_by','select')
    then raise exception 'Guest reads an uploader'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  begin
    perform public.start_studio_asset('sea.mp4',100,'footage','Sea');
    raise exception 'Unassigned editor wrote';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',admin,'role','authenticated')::text,true);
  perform public.grant_contribution(editor,'studio');
  perform set_config('request.jwt.claims', json_build_object('sub',editor,'role','authenticated')::text,true);
  asset := public.start_studio_asset('sea.mp4',100,'footage','Sea');
  if (select terms from public.studio_assets where id = asset) <> 'Free to use with credit'
    then raise exception 'A new file has no terms'; end if;
  select updated_at into strict stamp from public.studio_assets where id = asset;
  begin
    perform public.save_studio_asset(asset,stamp,'Sea','footage','Live action','Surf','A','Camera',false,
      'captured','original','Own work',array['Ocean'],'{}','{}','{}','{}','review');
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
  perform public.save_studio_asset(asset,stamp,'Sea','footage','Live action','Surf','A','Camera',false,
    'captured','original','Own work',array['Ocean'],'{}','{}','{}','{"Movement":"Pan"}','review');
  if not exists (select from public.studio_assets where id = asset and state = 'review' and subjects = array['Ocean'])
    then raise exception 'Review not saved'; end if;
  if not exists (select from public.studio_fold(array['review'], 'footage', 'oce', 'ocean') where id=asset) or
     not exists (select from public.studio_tags() where category='subjects' and lower(label)='ocean')
     then raise exception 'Tag lookup failed'; end if;
  begin
    perform public.save_studio_asset(asset,stamp - interval '1 second','Old','footage','','','','',false,
      '','pending','','{}','{}','{}','{}','{}','draft');
    raise exception 'Stale edit succeeded';
  exception when serialization_failure then null; end;
  -- A file is live on its name and its sentence, without tags or a description, but not without terms.
  perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
    'Sea','footage','Live action','','A','Camera',false,'captured','original','Own work','{}','{}','{}','{}','{}','review');
  begin
    perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
      'Sea','footage','Live action','','A','Camera',false,'captured','original','','{}','{}','{}','{}','{}','review');
    raise exception 'A file without terms went live';
  exception when check_violation then null; end;
  -- A community share is held to its credit alone, and to that much.
  begin
    perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
      'Sea','community','','','','',false,'','pending','','{}','{}','{}','{}','{}','review');
    raise exception 'Uncredited share went live';
  exception when check_violation then null; end;
  perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
    'Sea','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review');
  -- Two files of one album fold to one row, led by the lower number, and a name is one album.
  held := public.studio_album('Check album');
  if public.studio_album(' check ALBUM ') <> held then raise exception 'One name made two albums'; end if;
  second := public.start_studio_asset('sea-1.mp4',100,'community','Sea one');
  insert into storage.objects(bucket_id,name,metadata) values ('studio',second::text,'{"size":100,"mimetype":"video/mp4"}');
  perform public.finish_studio_asset(second);
  perform public.save_studio_asset(second,(select updated_at from public.studio_assets where id = second),
    'Sea one','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review',held,1,'Line');
  perform public.save_studio_asset(asset,(select updated_at from public.studio_assets where id = asset),
    'Sea','community','','','A','',false,'','pending','','{}','{}','{}','{}','{}','review',held,2,'Line');
  if (select f.id <> second or f.pieces <> 2 or f.firsts <> array[second,asset]
      from public.studio_fold(array['review'], 'community', 'check album') f)
    then raise exception 'An album does not fold'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',member,'role','authenticated')::text,true);
  if exists (select from public.studio_assets where id = asset) or
    exists (select from storage.objects where bucket_id='studio' and name=asset::text)
    then raise exception 'Member read Studio'; end if;
  -- A guest reads a live file and its record, and neither once it is a draft or put away.
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if not exists (select id from public.studio_assets where id = asset) or
    not exists (select from storage.objects where bucket_id='studio' and name=asset::text)
    then raise exception 'Guest cannot read a live file'; end if;
  if (select count(*) from public.studio_fold(array['review','draft'], null, 'check album') where pieces = 2) <> 1
    or not exists (select from public.studio_albums where id = held) then raise exception 'Guest cannot read a live album'; end if;
  begin
    perform public.studio_album('Guest album');
    raise exception 'Guest made an album';
  exception when insufficient_privilege then null; end;
  foreach other in array array['draft','archived'] loop
    execute 'reset role';
    update public.studio_assets set state = other where id = asset;
    execute 'set local role anon';
    if exists (select id from public.studio_assets where id = asset) or
      exists (select from storage.objects where bucket_id='studio' and name=asset::text)
      then raise exception 'Guest read a file that is %', other; end if;
    if (select pieces from public.studio_fold(array['review','draft','archived'], null, 'check album')) <> 1
      then raise exception 'Guest counted a file that is %', other; end if;
  end loop;
  -- With nothing live in it, the album is no guest's to read either.
  execute 'reset role';
  update public.studio_assets set state = 'draft' where id = second;
  execute 'set local role anon';
  if exists (select from public.studio_albums where id = held) then raise exception 'Guest read an album of drafts'; end if;
end $$;
rollback;
