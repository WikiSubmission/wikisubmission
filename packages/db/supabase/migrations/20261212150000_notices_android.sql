-- Notices reach the Android app: it reads them as the iPhone app does (`notices_for` with its
-- platform), and a notice may be narrowed to it. Versions still narrow the iPhone app alone, since
-- the two apps number their builds apart.

create or replace function public.notices_for(p_platform text, p_app_version text default null)
  returns table (id uuid, title text, body text, priority text, action_label text, action_href text,
    dismissible boolean, starts_at timestamptz, ends_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_platform is null or p_platform not in ('web', 'ios', 'android') then
    raise exception 'no such platform' using errcode = '22023';
  end if;
  return query
  select n.id, n.title, n.body, n.priority, n.action_label, n.action_href, n.dismissible,
    n.starts_at, n.ends_at, n.updated_at
  from public.notices n
  where n.published
    and n.starts_at <= now()
    and (n.ends_at is null or n.ends_at > now())
    and public.notice_reaches(n.audience, p_platform, p_app_version)
  order by case n.priority when 'high' then 0 when 'normal' then 1 else 2 end, n.starts_at desc, n.id
  limit 50;
end;
$$;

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
    where jsonb_typeof(p) <> 'string' or p #>> '{}' not in ('ios', 'android', 'web')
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
