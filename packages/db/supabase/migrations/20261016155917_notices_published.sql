-- A notice is shown or hidden, as a community is published or not, in place of being retired for
-- good: the dashboard opens each notice as a record whose Shown switch turns it on and off, and a
-- new notice begins hidden, as a title alone, its message written before it is shown. Removing
-- one deletes it. Every notice standing when this runs was shown and stays so.

alter table public.notices add column published boolean not null default true;
alter table public.notices alter column published set default false;
comment on column public.notices.published is 'Whether it is shown, while it holds: a new notice begins hidden, and an admin turns it on and off.';

alter table public.notices
  drop constraint notices_body_check,
  add constraint notices_body_check
    check (length(btrim(body)) <= 600 and translate(body, E'\n', '') !~ '[[:cntrl:]]'),
  add constraint notices_shown_has_body check (not published or length(btrim(body)) >= 1),
  alter column body set default '';

/**
 * The notices a reader sees now on a platform ('web' or 'ios'), the app saying its version: those
 * shown, started and not ended, whose audience takes them. Highest priority first, then newest.
 */
create or replace function public.notices_for(platform text, app_version text default null)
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
  where n.published
    and n.starts_at <= now()
    and (n.ends_at is null or n.ends_at > now())
    and public.notice_reaches(n.audience, platform, app_version)
  order by case n.priority when 'high' then 0 when 'normal' then 1 else 2 end, n.starts_at desc, n.id
  limit 50;
end;
$$;

/**
 * An admin writes a notice, or with `notice` changes one. A new one begins hidden; a change to a
 * shown one shows on every platform's next read, under the same id.
 */
create or replace function public.save_notice(
  notice uuid, title text, body text, priority text default 'normal',
  audience jsonb default '{}'::jsonb, action_label text default null, action_href text default null,
  dismissible boolean default true, starts_at timestamptz default null, ends_at timestamptz default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  kept jsonb;
  words text := btrim(replace(coalesce(body, ''), E'\r\n', E'\n'));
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
    where n.id = notice
    returning n.id into saved;
    if saved is null then raise exception 'no such notice' using errcode = '22023'; end if;
  end if;
  return saved;
end;
$$;

/**
 * An admin shows or hides a notice. Shown, it starts now unless it is set to start later; it must
 * have its message, and must not have ended.
 */
create function public.set_notice_published(notice uuid, published boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin shows a notice' using errcode = '42501';
  end if;
  update public.notices n set
    published = set_notice_published.published,
    starts_at = case when set_notice_published.published then greatest(n.starts_at, now()) else n.starts_at end,
    updated_at = now()
  where n.id = notice;
  if not found then raise exception 'no such notice' using errcode = '22023'; end if;
end;
$$;

/** An admin removes a notice: it is gone from every platform on its next read, and from the list. */
create function public.remove_notice(notice uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin removes a notice' using errcode = '42501';
  end if;
  delete from public.notices n where n.id = notice;
  if not found then raise exception 'no such notice' using errcode = '22023'; end if;
end;
$$;

drop function public.retire_notice(uuid);
drop index public.notices_live_idx;
alter table public.notices drop column retired_at;
create index notices_shown_idx on public.notices (starts_at desc) where published;

revoke all on function
  public.set_notice_published(uuid, boolean),
  public.remove_notice(uuid)
from public, anon, authenticated;
grant execute on function
  public.set_notice_published(uuid, boolean),
  public.remove_notice(uuid)
to authenticated, service_role;
