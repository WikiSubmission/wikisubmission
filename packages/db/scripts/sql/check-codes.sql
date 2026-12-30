-- Every record the site addresses by a code has one, of its own table's length and unique there.
begin;
do $$
declare t record; n int; made text; again text;
begin
  for t in select c.table_name as name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'code' and c.column_default like '%short_code(%'
  loop
    if not exists (select from pg_constraint where conrelid = format('public.%I', t.name)::regclass
      and conname = t.name || '_code' and contype = 'u') then raise exception '% codes may repeat', t.name; end if;
    if not exists (select from pg_constraint where conrelid = format('public.%I', t.name)::regclass
      and conname = t.name || '_code_shape') then raise exception '% codes have no shape', t.name; end if;
    n := coalesce(n, 0) + 1;
  end loop;
  if n < 20 then raise exception 'only % tables have codes', n; end if;

  -- A new row is given one, and a code already there is passed over.
  insert into public.music_genres(name, slug) values ('check codes', 'check-codes') returning code into made;
  if made !~ '^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}$' then raise exception 'a new row has no code: %', made; end if;
  perform setseed(0.19);
  again := public.short_code(6, 'public.music_genres');
  update public.music_genres set code = again where slug = 'check-codes';
  perform setseed(0.19);
  if public.short_code(6) <> again then raise exception 'the same seed made another code'; end if;
  perform setseed(0.19);
  if public.short_code(6, 'public.music_genres') = again then raise exception 'a code was given twice'; end if;

  if length(public.short_code(8)) <> 8 then raise exception 'a long code is not eight'; end if;
  if has_function_privilege('anon', 'public.short_code(int, regclass)', 'execute')
    or has_function_privilege('authenticated', 'public.short_code(int, regclass)', 'execute')
    then raise exception 'anyone may make codes'; end if;
end $$;
rollback;
