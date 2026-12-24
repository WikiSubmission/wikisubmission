-- A notice may be narrowed to versions of the Android app as it may to the iPhone app's: an update
-- notice reaches the builds that need it. The apps number their versions apart, so the audience
-- holds a range for each (`versions` the iPhone app's, `android_versions` the Android app's), and
-- each is judged on its own platform. Both apps already send their version to notices_for.

create or replace function public.notice_audience(audience jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  a jsonb := coalesce(audience, '{}'::jsonb);
  key text;
  range text;
  v text;
begin
  if jsonb_typeof(a) <> 'object' then
    raise exception 'an audience is an object' using errcode = '23514';
  end if;
  for key in select jsonb_object_keys(a) loop
    if key not in ('who', 'role', 'platforms', 'versions', 'android_versions', 'people') then
      raise exception 'an audience has no %', key using errcode = '23514';
    end if;
  end loop;
  if a ? 'who' and (jsonb_typeof(a->'who') <> 'string' or a->>'who' not in ('everyone', 'members', 'guests')) then
    raise exception 'no such audience' using errcode = '23514';
  end if;
  if a ? 'role' and jsonb_typeof(a->'role') <> 'null' then
    if not (a->>'role' = any (enum_range(null::public.app_role)::text[])) then
      raise exception 'no such role' using errcode = '23514';
    end if;
    if a->>'who' = 'guests' then
      raise exception 'guests hold no role' using errcode = '23514';
    end if;
  end if;
  if a ? 'people' then
    if jsonb_typeof(a->'people') <> 'array' or jsonb_array_length(a->'people') = 0
      or jsonb_array_length(a->'people') > 200 or exists (
        select 1 from jsonb_array_elements(a->'people') p
        where jsonb_typeof(p) <> 'string'
          or p #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) then
      raise exception 'people are 1 to 200 account ids' using errcode = '23514';
    end if;
    if a->>'who' = 'guests' then
      raise exception 'people chosen by name are members' using errcode = '23514';
    end if;
  end if;
  if a ? 'platforms' and (jsonb_typeof(a->'platforms') <> 'array' or exists (
    select 1 from jsonb_array_elements(a->'platforms') p
    where jsonb_typeof(p) <> 'string' or p #>> '{}' not in ('ios', 'android', 'web')
  )) then
    raise exception 'no such platform' using errcode = '23514';
  end if;
  foreach range in array array['versions', 'android_versions'] loop
    continue when not a ? range;
    if jsonb_typeof(a->range) <> 'object' or exists (
      select 1 from jsonb_object_keys(a->range) k where k not in ('min', 'max')
    ) then
      raise exception 'versions are a min and a max' using errcode = '23514';
    end if;
    foreach v in array array[a->range->>'min', a->range->>'max'] loop
      if v is not null and v !~ '^\d{1,6}(\.\d{1,6}){0,2}$' then
        raise exception 'a version is numbers between dots' using errcode = '23514';
      end if;
    end loop;
    if public.version_parts(a->range->>'min') > public.version_parts(a->range->>'max', 999999) then
      raise exception 'the least version is above the greatest' using errcode = '23514';
    end if;
  end loop;
  return a;
end;
$$;

create or replace function public.notice_reaches(audience jsonb, platform text, app_version text)
returns boolean
language sql stable set search_path = '' as $$
  select
    case coalesce(audience->>'who', 'everyone')
      when 'members' then auth.uid() is not null
      when 'guests' then auth.uid() is null
      else true
    end
    and (audience->>'role' is null or public.has_role((audience->>'role')::public.app_role))
    and (not audience ? 'people' or (auth.uid() is not null and audience->'people' ? auth.uid()::text))
    and (coalesce(jsonb_array_length(audience->'platforms'), 0) = 0 or audience->'platforms' ? platform)
    -- The site is always its latest. Each app is narrowed by its own range, since the two number
    -- their versions apart.
    and coalesce((
      select public.version_parts(app_version) is not null
        and (r.range->>'min' is null
          or public.version_parts(app_version) >= public.version_parts(r.range->>'min'))
        and (r.range->>'max' is null
          or public.version_parts(app_version) <= public.version_parts(r.range->>'max', 999999))
      from (select audience->(case platform when 'ios' then 'versions' when 'android' then 'android_versions' end) as range) r
      where r.range is not null
    ), true);
$$;
