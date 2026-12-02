-- Fails (raises) when a city for the practices stops being its owner's alone: a reader without a
-- sign-in keeps none, a member sets, replaces and removes their own and reads no one else's (an
-- admin included), a browser writes none directly, and the bounds hold. Everything is made for
-- the test and rolled back with it.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000051', 'practices-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000052', 'practices-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000052';

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000051';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000052';
  kept public.practice_places;
  n integer;
  refused boolean;
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  refused := false;
  begin
    perform public.set_practice_place('Home', 0, 0, 'UTC');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a reader without a sign-in kept a city'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  perform public.set_practice_place(' Home ', 0, 0, 'UTC');
  perform public.set_practice_place('Tucson, AZ, USA', 32.2226, -110.9747, 'America/Phoenix');
  select * into kept from public.practice_places;
  if kept.user_id <> member_id or kept.label <> 'Tucson, AZ, USA' or kept.time_zone <> 'America/Phoenix' then
    raise exception 'a second city did not replace the first for its owner';
  end if;

  refused := false;
  begin
    update public.practice_places set label = 'Direct';
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser wrote a city directly'; end if;
  refused := false;
  begin
    perform public.set_practice_place('Invalid', 91, 0, 'UTC');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a latitude past the pole was kept'; end if;
  refused := false;
  begin
    perform public.set_practice_place('Invalid', 'NaN'::double precision, 0, 'UTC');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a NaN latitude was kept'; end if;
  refused := false;
  begin
    perform public.set_practice_place('Invalid', 0, 0, 'Mars/Olympus');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'an unknown time zone was kept'; end if;
  -- Names the database knows but the worker's Intl does not: never kept, or no plan is made.
  refused := false;
  begin
    perform public.set_practice_place('Invalid', 0, 0, 'Factory');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'the Factory time zone was kept'; end if;
  refused := false;
  begin
    perform public.set_practice_place('Invalid', 0, 0, 'posix/America/Phoenix');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a posix/ time zone was kept'; end if;
  refused := false;
  begin
    perform public.set_practice_place(E'Two\nlines', 0, 0, 'UTC');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a name with a line break was kept'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.practice_places;
  if n <> 0 then raise exception 'an admin read someone else''s city'; end if;
  perform public.set_practice_place('Admin home', 0, 0, 'UTC');

  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.practice_places;
  if n <> 1 then raise exception 'a member did not read exactly their own city'; end if;
  perform public.remove_practice_place();
  select count(*) into n from public.practice_places;
  if n <> 0 then raise exception 'a removed city remained'; end if;

  execute 'reset role';
  select count(*) into n from public.practice_places where user_id = admin_id;
  if n <> 1 then raise exception 'a member removed someone else''s city'; end if;
  raise notice 'a city is its owner''s alone, replaced and removed by them, and its bounds hold';
end $$;
rollback;
