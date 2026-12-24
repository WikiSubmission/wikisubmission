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
  stamp timestamptz;
begin
  if has_table_privilege('anon','public.studio_assets','select') then raise exception 'Guest catalog'; end if;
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
  if not exists (select from public.search_studio_assets('oce') where id=asset) or
     not exists (select from public.studio_tags() where category='subjects' and lower(label)='ocean')
     then raise exception 'Tag lookup failed'; end if;
  begin
    perform public.save_studio_asset(asset,stamp - interval '1 second','Old','footage','','','','',false,
      '','pending','','{}','{}','{}','{}','{}','draft');
    raise exception 'Stale edit succeeded';
  exception when serialization_failure then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub',member,'role','authenticated')::text,true);
  if exists (select from public.studio_assets where id = asset) or
    exists (select from storage.objects where bucket_id='studio' and name=asset::text)
    then raise exception 'Member read Studio'; end if;
end $$;
rollback;
