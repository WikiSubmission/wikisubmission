-- What's New: an edition for a version of the app, a short list of what that version brought,
-- each feature a name, one line, an SF Symbol or a picture's address, and where on the site or in
-- the app it leads. A notice is a message for an audience over a span of time; an edition belongs
-- to a version and is shown once, to a build at or past that version that has not seen it, so it
-- has no audience, priority, start or end. A draft until it is published; only a published one is
-- shown, and never without a feature. Content, logged in content_changes and copied by pnpm db
-- sync; read by developers, written by admins, and read by everyone through whats_new_for, which
-- leaves out what the caller's build is too old for. An edition is one platform's, since each
-- app numbers its own versions and gets its features at its own pace: 'ios' today, 'android' for
-- an app there, and 'web' should the site have editions of its own.

create table public.whats_new_editions (
  id uuid primary key default public.uuid7(),
  platform text not null default 'ios' check (platform in ('ios', 'android', 'web')),
  version text not null check (version ~ '^\d{1,6}(\.\d{1,6}){0,2}$'),
  title text not null default '' check (length(title) <= 60 and title !~ '[[:cntrl:]]'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.whats_new_editions is 'What a version of the app brought, shown once after updating to it and kept under What''s New. Content, logged in content_changes; read by developers, written by admins, served by whats_new_for.';
comment on column public.whats_new_editions.platform is 'Whose edition it is: ios, android or web. A version is one platform''s; 4.5 on one says nothing of 4.5 on another.';
comment on column public.whats_new_editions.version is 'The version it belongs to, as numbers between dots; 4.5 and 4.5.0 are one version.';
comment on column public.whats_new_editions.title is 'The sheet''s title; empty reads What''s New.';
comment on column public.whats_new_editions.published_at is 'When it was published; null is a draft, which only a developer sees.';
-- One edition to a version, however the version is written.
create unique index whats_new_editions_version on public.whats_new_editions
  (platform, public.version_parts(version));

create table public.whats_new_features (
  id uuid primary key default public.uuid7(),
  edition uuid not null references public.whats_new_editions (id) on delete cascade,
  position integer not null default 0,
  title text not null check (length(btrim(title)) between 1 and 40 and title !~ '[[:cntrl:]]'),
  body text not null check (length(btrim(body)) between 1 and 160 and body !~ '[[:cntrl:]]'),
  symbol text not null default 'sparkles' check (symbol ~ '^[a-z0-9]+(\.[a-z0-9]+)*$' and length(symbol) <= 60),
  image_url text check (image_url ~ '^https://[^\s"<>]+$' and length(image_url) <= 500),
  href text check (href ~ '^/[A-Za-z0-9/_.?=&%#:~-]*$' and length(href) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.whats_new_features is 'A feature of an edition, in the order drawn. Content, logged in content_changes.';
comment on column public.whats_new_features.symbol is 'An SF Symbol''s name, drawn where there is no picture or it does not load.';
comment on column public.whats_new_features.image_url is 'A picture''s address, drawn in the symbol''s place.';
comment on column public.whats_new_features.href is 'A page on the site, which the app opens as its own screen; null leads nowhere.';
create index whats_new_features_edition on public.whats_new_features (edition, position);

alter table public.whats_new_editions enable row level security;
alter table public.whats_new_features enable row level security;
revoke all on public.whats_new_editions, public.whats_new_features from anon, authenticated;
create policy "Developers read editions" on public.whats_new_editions
  for select to authenticated using ((select public.has_role('developer')));
create policy "Developers read features" on public.whats_new_features
  for select to authenticated using ((select public.has_role('developer')));
grant select on public.whats_new_editions, public.whats_new_features to authenticated;
grant all on public.whats_new_editions, public.whats_new_features to service_role;
grant select on public.whats_new_editions, public.whats_new_features to drift_reader;
create trigger whats_new_editions_record_changes after insert or delete or update on public.whats_new_editions
  for each row execute function public.record_content_change();
create trigger whats_new_editions_refuse_truncate before truncate on public.whats_new_editions
  for each statement execute function public.refuse_content_truncate();
create trigger whats_new_features_record_changes after insert or delete or update on public.whats_new_features
  for each row execute function public.record_content_change();
create trigger whats_new_features_refuse_truncate before truncate on public.whats_new_features
  for each statement execute function public.refuse_content_truncate();

/** The most features an edition holds: a sheet a reader takes in at a glance. */
create function public.whats_new_most() returns integer
language sql immutable set search_path = '' as $$ select 8 $$;

/**
 * The editions a reader may see on a platform, newest version first, each with its features in
 * order: the published ones at or under the build's version (every one where no version is said,
 * as the site says none). A developer also reads the drafts, marked by a null published_at, so
 * one can be looked at in the app before it is published; the app never raises a draft by itself.
 * Anyone may call it.
 */
create function public.whats_new_for(p_platform text, p_app_version text default null)
returns table (
  id uuid, version text, title text, published_at timestamptz, updated_at timestamptz, features jsonb
)
language plpgsql stable security definer set search_path = '' as $$
declare
  build integer[] := public.version_parts(p_app_version);
begin
  if p_platform is null or p_platform not in ('ios', 'android', 'web') then
    raise exception 'no such platform' using errcode = '22023';
  end if;
  return query
  select e.id, e.version, e.title, e.published_at,
    greatest(e.updated_at, (select max(f.updated_at) from public.whats_new_features f where f.edition = e.id)),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'title', f.title, 'body', f.body, 'symbol', f.symbol,
        'image_url', f.image_url, 'href', f.href) order by f.position, f.id)
      from public.whats_new_features f where f.edition = e.id), '[]'::jsonb)
  from public.whats_new_editions e
  where e.platform = p_platform
    and (e.published_at is not null or public.has_role('developer'))
    and (build is null or public.version_parts(e.version) <= build)
  order by public.version_parts(e.version) desc
  limit 50;
end;
$$;

/**
 * An admin begins an edition for a version, a draft, or with p_edition changes its version or
 * title. A version another edition of the platform holds is refused (unique_violation).
 */
create function public.save_whats_new_edition(
  p_version text, p_title text default '', p_platform text default 'ios', p_edition uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin writes an edition' using errcode = '42501';
  end if;
  if p_edition is null then
    insert into public.whats_new_editions (platform, version, title)
    values (p_platform, btrim(p_version), btrim(coalesce(p_title, '')))
    returning id into saved;
  else
    update public.whats_new_editions e set
      version = btrim(p_version), title = btrim(coalesce(p_title, '')), updated_at = now()
    where e.id = p_edition
    returning e.id into saved;
    if saved is null then raise exception 'no such edition' using errcode = '22023'; end if;
  end if;
  return saved;
end;
$$;

/**
 * An admin publishes an edition or takes it back to a draft. One with no feature is not
 * published (check_violation). Publishing again keeps the moment it was first published.
 */
create function public.set_whats_new_published(p_edition uuid, p_published boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an edition' using errcode = '42501';
  end if;
  if p_published and not exists (select 1 from public.whats_new_features f where f.edition = p_edition) then
    if not exists (select 1 from public.whats_new_editions e where e.id = p_edition) then
      raise exception 'no such edition' using errcode = '22023';
    end if;
    raise exception 'an edition needs a feature' using errcode = '23514';
  end if;
  update public.whats_new_editions e set
    published_at = case when p_published then coalesce(e.published_at, now()) end,
    updated_at = now()
  where e.id = p_edition;
  if not found then raise exception 'no such edition' using errcode = '22023'; end if;
end;
$$;

/** An admin removes an edition and its features. */
create function public.remove_whats_new_edition(p_edition uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin removes an edition' using errcode = '42501';
  end if;
  delete from public.whats_new_editions e where e.id = p_edition;
  if not found then raise exception 'no such edition' using errcode = '22023'; end if;
end;
$$;

/**
 * An admin adds a feature to an edition, last in its order, or with p_feature rewrites one. An
 * edition holds whats_new_most at most (check_violation past it).
 */
create function public.save_whats_new_feature(
  p_edition uuid, p_title text, p_body text, p_symbol text default 'sparkles',
  p_image_url text default null, p_href text default null, p_feature uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  held integer;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin writes a feature' using errcode = '42501';
  end if;
  if p_feature is null then
    -- The edition's row is held while its features are counted, so two adds at once cannot both
    -- be the last one allowed.
    perform 1 from public.whats_new_editions e where e.id = p_edition for update;
    if not found then raise exception 'no such edition' using errcode = '22023'; end if;
    select count(*) into held from public.whats_new_features f where f.edition = p_edition;
    if held >= public.whats_new_most() then
      raise exception 'an edition holds % features at most', public.whats_new_most() using errcode = '23514';
    end if;
    insert into public.whats_new_features (edition, position, title, body, symbol, image_url, href)
    select p_edition, coalesce(max(f.position), 0) + 1, btrim(p_title), btrim(p_body),
      coalesce(nullif(btrim(p_symbol), ''), 'sparkles'), nullif(btrim(p_image_url), ''), nullif(btrim(p_href), '')
    from public.whats_new_features f where f.edition = p_edition
    returning id into saved;
  else
    update public.whats_new_features f set
      title = btrim(p_title), body = btrim(p_body),
      symbol = coalesce(nullif(btrim(p_symbol), ''), 'sparkles'),
      image_url = nullif(btrim(p_image_url), ''), href = nullif(btrim(p_href), ''),
      updated_at = now()
    where f.id = p_feature
    returning f.id into saved;
    if saved is null then raise exception 'no such feature' using errcode = '22023'; end if;
  end if;
  return saved;
end;
$$;

/** An admin removes a feature. A published edition keeps its last one (check_violation). */
create function public.remove_whats_new_feature(p_feature uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  of_edition uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin removes a feature' using errcode = '42501';
  end if;
  select f.edition into of_edition from public.whats_new_features f where f.id = p_feature;
  if of_edition is null then raise exception 'no such feature' using errcode = '22023'; end if;
  if exists (select 1 from public.whats_new_editions e where e.id = of_edition and e.published_at is not null)
    and (select count(*) from public.whats_new_features f where f.edition = of_edition) = 1 then
    raise exception 'a published edition keeps a feature' using errcode = '23514';
  end if;
  delete from public.whats_new_features f where f.id = p_feature;
end;
$$;

/**
 * An admin sets the order of an edition's features: every one of them, each once, in the order
 * drawn. A list that is not exactly the edition's features is refused.
 */
create function public.order_whats_new_features(p_edition uuid, p_order uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin orders features' using errcode = '42501';
  end if;
  if (select array_agg(f.id order by f.id) from public.whats_new_features f where f.edition = p_edition)
    is distinct from (select array_agg(o order by o) from unnest(p_order) o) then
    raise exception 'the order is not the edition''s features' using errcode = '22023';
  end if;
  update public.whats_new_features f set position = o.place, updated_at = now()
  from unnest(p_order) with ordinality o (id, place)
  where f.id = o.id and f.edition = p_edition and f.position is distinct from o.place;
end;
$$;

revoke all on function
  public.whats_new_most(),
  public.whats_new_for(text, text),
  public.save_whats_new_edition(text, text, text, uuid),
  public.set_whats_new_published(uuid, boolean),
  public.remove_whats_new_edition(uuid),
  public.save_whats_new_feature(uuid, text, text, text, text, text, uuid),
  public.remove_whats_new_feature(uuid),
  public.order_whats_new_features(uuid, uuid[])
from public, anon, authenticated;
grant execute on function public.whats_new_for(text, text) to anon, authenticated, service_role;
grant execute on function
  public.save_whats_new_edition(text, text, text, uuid),
  public.set_whats_new_published(uuid, boolean),
  public.remove_whats_new_edition(uuid),
  public.save_whats_new_feature(uuid, text, text, text, text, text, uuid),
  public.remove_whats_new_feature(uuid),
  public.order_whats_new_features(uuid, uuid[])
to authenticated, service_role;
grant execute on function public.whats_new_most() to service_role;
