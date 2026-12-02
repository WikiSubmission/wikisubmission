-- Fails (raises) when a person's prayers stop being theirs alone: one marks and unmarks a prayer of
-- their own day and reads it back; another reads none of it; a guest keeps none on the server; no
-- table is read directly; a day more than a week past or a sixth prayer is refused. Rolled back.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000b01', 'prayer-one@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000b02', 'prayer-two@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

do $$
declare
  one constant uuid := '00000000-0000-4000-8000-000000000b01';
  two constant uuid := '00000000-0000-4000-8000-000000000b02';
  today constant date := (now() at time zone 'utc')::date;
  marked smallint[];
  n integer;
  refused boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', one, 'role', 'authenticated')::text, true);
  perform public.set_prayer(today, 0, true);
  perform public.set_prayer(today, 1, true);
  perform public.set_prayer(today, 1, true);
  perform public.set_prayer(today - 1, 4, true);
  perform public.set_prayer(today, 0, false);
  select p.prayers into marked from public.prayer_days(today - 7, today) p where p.day = today;
  if marked is distinct from array[1]::smallint[] then raise exception 'one''s day came back as %', marked; end if;
  select count(*) into n from public.prayer_days(today - 7, today);
  if n <> 2 then raise exception 'one has % days of prayers, not two', n; end if;

  refused := false;
  begin
    perform public.set_prayer(today - 8, 0, true);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a prayer more than a week past was kept'; end if;
  refused := false;
  begin
    perform public.set_prayer(today, 5, true);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a sixth prayer was kept'; end if;
  refused := false;
  begin
    perform 1 from public.prayer_marks limit 1;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member read the prayer marks table'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', two, 'role', 'authenticated')::text, true);
  select count(*) into n from public.prayer_days(today - 7, today);
  if n <> 0 then raise exception 'another person read one''s prayers'; end if;

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  refused := false;
  begin
    perform public.set_prayer(today, 0, true);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a guest kept a prayer on the server'; end if;
  execute 'reset role';

  raise notice 'prayers are kept for the person alone: marked and unmarked on their own days, read back by them, refused to others, to guests, past a week and past five';
end
$$;

rollback;
