-- A notice may be shown to people chosen by name, as an announcement may be sent to them: the
-- audience gains `people`, a list of account ids (200 at most), and a notice so addressed reaches
-- a signed-in reader only when they are one of them. People are members, never guests. The site's
-- cached read is a guest's, so such a notice appears once the browser reads for its own reader,
-- as one for members already does.

create or replace function public.notice_audience(audience jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  a jsonb := coalesce(audience, '{}'::jsonb);
  key text;
  v text;
begin
  if jsonb_typeof(a) <> 'object' then
    raise exception 'an audience is an object' using errcode = '23514';
  end if;
  for key in select jsonb_object_keys(a) loop
    if key not in ('who', 'role', 'platforms', 'versions', 'people') then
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
    where jsonb_typeof(p) <> 'string' or p #>> '{}' not in ('ios', 'web')
  )) then
    raise exception 'no such platform' using errcode = '23514';
  end if;
  if a ? 'versions' then
    if jsonb_typeof(a->'versions') <> 'object' or exists (
      select 1 from jsonb_object_keys(a->'versions') k where k not in ('min', 'max')
    ) then
      raise exception 'versions are a min and a max' using errcode = '23514';
    end if;
    foreach v in array array[a->'versions'->>'min', a->'versions'->>'max'] loop
      if v is not null and v !~ '^\d{1,6}(\.\d{1,6}){0,2}$' then
        raise exception 'a version is numbers between dots' using errcode = '23514';
      end if;
    end loop;
    if public.version_parts(a->'versions'->>'min') > public.version_parts(a->'versions'->>'max', 999999) then
      raise exception 'the least version is above the greatest' using errcode = '23514';
    end if;
  end if;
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
    -- The site is always its latest; versions narrow the app alone.
    and (platform <> 'ios' or audience->'versions' is null or (
      public.version_parts(app_version) is not null
      and (audience->'versions'->>'min' is null
        or public.version_parts(app_version) >= public.version_parts(audience->'versions'->>'min'))
      and (audience->'versions'->>'max' is null
        or public.version_parts(app_version) <= public.version_parts(audience->'versions'->>'max', 999999))
    ));
$$;
