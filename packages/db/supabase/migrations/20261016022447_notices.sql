-- Notices: short messages the site and the app show while they hold, each with one id on every
-- platform. A notice has a title, a body in a little Markdown (links, bold, italic, paragraphs and
-- lists), an optional call to action, a priority and an audience. Its priority decides where it
-- stands: low is listed under Notices, normal is also a card at the head of the account, and high
-- is the strip atop every page of the site (a card in the app). The audience narrows who sees it:
-- everyone, members or guests, a least role, the site or the app, and for the app a range of
-- versions. A notice holds from its start until its end or until an admin retires it; an edit
-- shows on the next read. Content, logged in content_changes and copied by pnpm db sync; read by
-- developers, written by admins, and read by everyone through notices_for, which applies the
-- audience on the server so a new kind of target is one change here.

create table public.notices (
  id uuid primary key default public.uuid7(),
  title text not null check (length(btrim(title)) between 1 and 80 and title !~ '[[:cntrl:]]'),
  body text not null
    check (length(btrim(body)) between 1 and 600 and translate(body, E'\n', '') !~ '[[:cntrl:]]'),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  audience jsonb not null default '{}'::jsonb
    check (jsonb_typeof(audience) = 'object' and pg_column_size(audience) <= 1024),
  action_label text check (length(btrim(action_label)) between 1 and 30 and action_label !~ '[[:cntrl:]]'),
  action_href text
    check (action_href ~ '^(/[A-Za-z0-9/_.?=&%#:~-]*|https://[^\s"<>]+)$' and length(action_href) <= 300),
  dismissible boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notices_action_whole check ((action_label is null) = (action_href is null)),
  constraint notices_ends_after_start check (ends_at is null or ends_at > starts_at)
);
comment on table public.notices is 'Notices the site and the app show while they hold: a title, a Markdown body, a call to action, a priority and an audience. Content, logged in content_changes; read by developers, written by admins, served by notices_for.';
comment on column public.notices.priority is 'Where it stands: low is listed under Notices; normal is also a card at the head of the account; high is the strip atop every page of the site and a card in the app.';
comment on column public.notices.audience is 'Who sees it: {who: everyone, members or guests; role, the least a member holds; platforms, ios or web; versions, {min, max} of the app, inclusive}. Empty is everyone everywhere.';
comment on column public.notices.dismissible is 'Whether a reader may close its strip or card; it stays listed under Notices either way.';
create index notices_live_idx on public.notices (starts_at desc) where retired_at is null;

alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
create policy "Developers read notices" on public.notices
  for select to authenticated using ((select public.has_role('developer')));
grant select on public.notices to authenticated;
grant all on public.notices to service_role;
grant select on public.notices to drift_reader;
create trigger notices_record_changes after insert or delete or update on public.notices
  for each row execute function public.record_content_change();
create trigger notices_refuse_truncate before truncate on public.notices
  for each statement execute function public.refuse_content_truncate();

/**
 * A version's parts as three numbers, from its leading digits ("4.0 (1)" is 4.0.0). A part left
 * out is `pad`: zero for a floor, and a large number for a ceiling, so a ceiling of 4.1 takes
 * every 4.1 release. Null when it does not begin with a number.
 */
create function public.version_parts(version text, pad integer default 0) returns integer[]
language sql immutable set search_path = '' as $$
  select case when m is null then null
    else (string_to_array(m, '.')::integer[] || array[pad, pad, pad])[1:3] end
  from (select substring(version from '^\s*(\d{1,6}(?:\.\d{1,6}){0,2})') as m) s;
$$;

/** Whether a notice's audience takes this reader, on this platform, at this version of the app. */
create function public.notice_reaches(audience jsonb, platform text, app_version text)
returns boolean
language sql stable set search_path = '' as $$
  select
    case coalesce(audience->>'who', 'everyone')
      when 'members' then auth.uid() is not null
      when 'guests' then auth.uid() is null
      else true
    end
    and (audience->>'role' is null or public.has_role((audience->>'role')::public.app_role))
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

/**
 * The notices a reader sees now on a platform ('web' or 'ios'), the app saying its version:
 * those that have started, have not ended or been retired, and whose audience takes them. Highest
 * priority first, then newest. Anyone may call it; it answers only what that reader may see.
 */
create function public.notices_for(platform text, app_version text default null)
returns table (
  id uuid, title text, body text, priority text, action_label text, action_href text,
  dismissible boolean, starts_at timestamptz, ends_at timestamptz, updated_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if platform is null or platform not in ('web', 'ios') then
    raise exception 'no such platform' using errcode = '22023';
  end if;
  return query
  select n.id, n.title, n.body, n.priority, n.action_label, n.action_href, n.dismissible,
    n.starts_at, n.ends_at, n.updated_at
  from public.notices n
  where n.retired_at is null
    and n.starts_at <= now()
    and (n.ends_at is null or n.ends_at > now())
    and public.notice_reaches(n.audience, platform, app_version)
  order by case n.priority when 'high' then 0 when 'normal' then 1 else 2 end, n.starts_at desc, n.id
  limit 50;
end;
$$;

/** An audience as a notice keeps it, or a check_violation saying why it cannot be kept. */
create function public.notice_audience(audience jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  a jsonb := coalesce(audience, '{}'::jsonb);
  key text;
  v text;
begin
  if jsonb_typeof(a) <> 'object' then
    raise exception 'an audience is an object' using errcode = '23514';
  end if;
  for key in select jsonb_object_keys(a) loop
    if key not in ('who', 'role', 'platforms', 'versions') then
      raise exception 'an audience has no %', key using errcode = '23514';
    end if;
  end loop;
  if a ? 'who' and (jsonb_typeof(a->'who') <> 'string' or a->>'who' not in ('everyone', 'members', 'guests')) then
    raise exception 'no such audience' using errcode = '23514';
  end if;
  if a ? 'role' and jsonb_typeof(a->'role') <> 'null' then
    if a->>'role' not in ('member', 'contributor', 'council', 'developer', 'admin', 'board') then
      raise exception 'no such role' using errcode = '23514';
    end if;
    if a->>'who' = 'guests' then
      raise exception 'guests hold no role' using errcode = '23514';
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

/**
 * An admin writes a notice, or with `notice` changes one that is not retired. Every platform shows
 * the change on its next read, under the same id.
 */
create function public.save_notice(
  notice uuid, title text, body text, priority text default 'normal',
  audience jsonb default '{}'::jsonb, action_label text default null, action_href text default null,
  dismissible boolean default true, starts_at timestamptz default null, ends_at timestamptz default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  kept jsonb;
  words text := btrim(replace(body, E'\r\n', E'\n'));
begin
  if not public.has_role('admin') then
    raise exception 'only an admin writes a notice' using errcode = '42501';
  end if;
  kept := public.notice_audience(audience);
  if notice is null then
    insert into public.notices
      (title, body, priority, audience, action_label, action_href, dismissible, starts_at, ends_at)
    values (btrim(title), words, priority, kept, nullif(btrim(action_label), ''),
      nullif(btrim(action_href), ''), coalesce(dismissible, true), coalesce(starts_at, now()), ends_at)
    returning id into saved;
  else
    update public.notices n set
      title = btrim(save_notice.title),
      body = words,
      priority = save_notice.priority,
      audience = kept,
      action_label = nullif(btrim(save_notice.action_label), ''),
      action_href = nullif(btrim(save_notice.action_href), ''),
      dismissible = coalesce(save_notice.dismissible, true),
      starts_at = coalesce(save_notice.starts_at, n.starts_at),
      ends_at = save_notice.ends_at,
      updated_at = now()
    where n.id = notice and n.retired_at is null
    returning n.id into saved;
    if saved is null then raise exception 'no such notice' using errcode = '22023'; end if;
  end if;
  return saved;
end;
$$;

/** An admin retires a notice: every platform drops it on its next read. It is not shown again. */
create function public.retire_notice(notice uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin retires a notice' using errcode = '42501';
  end if;
  update public.notices n set retired_at = now(), updated_at = now()
  where n.id = notice and n.retired_at is null;
  if not found then raise exception 'no such notice' using errcode = '22023'; end if;
end;
$$;

revoke all on function
  public.version_parts(text, integer),
  public.notice_reaches(jsonb, text, text),
  public.notice_audience(jsonb),
  public.notices_for(text, text),
  public.save_notice(uuid, text, text, text, jsonb, text, text, boolean, timestamptz, timestamptz),
  public.retire_notice(uuid)
from public, anon, authenticated;
grant execute on function public.notices_for(text, text) to anon, authenticated, service_role;
grant execute on function
  public.save_notice(uuid, text, text, text, jsonb, text, text, boolean, timestamptz, timestamptz),
  public.retire_notice(uuid)
to authenticated, service_role;
grant execute on function
  public.version_parts(text, integer),
  public.notice_reaches(jsonb, text, text),
  public.notice_audience(jsonb)
to service_role;
