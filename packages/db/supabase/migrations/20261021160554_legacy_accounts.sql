-- Accounts from the old stack. The old website signed people in with Google, Apple, Discord or an
-- emailed code and kept their bookmarks, notes and collections in ws-backend's own database; its
-- editors had roles there. None of them has an account here yet. Each old account is staged once
-- as a row here, already in this stack's shape (`packages/db/scripts/legacy/ws-backend-export.sql`
-- writes the rows, loaded with pnpm db prod:run), and is claimed when its person signs in, on the
-- site or in the app alike: by the same email, once Auth has confirmed it, or by the same Google
-- or Apple account. Its bookmarks merge into theirs and an editor's role comes with it, never past
-- contributor. Private runtime data: no browser role reads or writes it, and pnpm db sync never
-- copies it.

create table public.legacy_accounts (
  id uuid primary key default public.uuid7(),
  email text not null unique check (email = lower(email)),
  -- The Google or Apple account the old site knew it by (its "google:<sub>" or "apple:<sub>").
  google_sub text,
  apple_sub text,
  -- What an editor there is here; a member is null.
  role public.app_role check (role <= 'contributor'),
  -- Rows of `bookmarks` as `set_bookmark` takes them: {kind, ref, note, tags, created_at}.
  bookmarks jsonb not null default '[]' check (jsonb_typeof(bookmarks) = 'array'),
  created_at timestamptz not null default now(),
  -- Who claimed it and when. A claimed row keeps no bookmarks, and stays so that loading the
  -- export again does not bring back one its owner has since removed; it goes with their account.
  claimed_by uuid references public.profiles (id) on delete cascade,
  claimed_at timestamptz,
  check ((claimed_by is null) = (claimed_at is null))
);

create index legacy_accounts_google_idx on public.legacy_accounts (google_sub) where google_sub is not null;
create index legacy_accounts_apple_idx on public.legacy_accounts (apple_sub) where apple_sub is not null;
create index legacy_accounts_claimed_by_idx on public.legacy_accounts (claimed_by);

comment on table public.legacy_accounts is
  'Accounts from the old website and ws-backend, staged in this stack''s shape and claimed at their owner''s sign-in. Private runtime data.';

alter table public.legacy_accounts enable row level security;
grant all on public.legacy_accounts to service_role;

/*
 * Claims every unclaimed old account that is this person's: by email once Auth has confirmed it,
 * or by a Google or Apple identity linked to them. Each bookmark merges as a merge up does, the
 * same verse more than once included: one already kept keeps its note unless it had none, the
 * tags join, and the date is the earliest, since it was kept on the old site first. One
 * the table refuses is left behind, and none past an account's 5,000. A role rises to the old
 * one, never falls. Returns how many bookmarks it kept.
 */
create function public.claim_legacy_accounts(p_user uuid, p_email text, p_confirmed boolean)
returns integer
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  account public.legacy_accounts;
  b jsonb;
  tags text[];
  kept integer := 0;
begin
  for account in
    select * from public.legacy_accounts a
    where a.claimed_at is null and (
      (p_confirmed and a.email = lower(p_email))
      or exists (
        select 1 from auth.identities i
        where i.user_id = p_user and (
          (i.provider = 'google' and i.provider_id = a.google_sub)
          or (i.provider = 'apple' and i.provider_id = a.apple_sub)
        )
      )
    )
    for update skip locked
  loop
    for b in select * from jsonb_array_elements(account.bookmarks) loop
      exit when (select count(*) from public.bookmarks where user_id = p_user) >= 5000;
      begin
        tags := (public.bookmark_tags(array(
          select left(t, 40) from jsonb_array_elements_text(coalesce(b -> 'tags', '[]')) t
        )))[1:10];
        insert into public.bookmarks as k (user_id, kind, ref, note, tags, created_at)
          values (p_user, b ->> 'kind', b ->> 'ref', left(coalesce(b ->> 'note', ''), 2000),
            coalesce(tags, '{}'), least(coalesce((b ->> 'created_at')::timestamptz, now()), now()))
          on conflict (user_id, kind, ref) do update set
            note = case when k.note = '' then excluded.note else k.note end,
            tags = coalesce((public.bookmark_tags(k.tags || excluded.tags))[1:10], '{}'),
            created_at = least(k.created_at, excluded.created_at),
            updated_at = now();
        kept := kept + 1;
      exception when others then
        -- A bookmark the table refuses (a verse it has no row for, a malformed one) stays behind.
        null;
      end;
    end loop;
    if account.role is not null then
      update public.profiles set role = account.role where id = p_user and role < account.role;
    end if;
    update public.legacy_accounts
      set claimed_by = p_user, claimed_at = now(), bookmarks = '[]'
      where id = account.id;
  end loop;
  return kept;
end;
$$;
revoke all on function public.claim_legacy_accounts(uuid, text, boolean) from public, anon, authenticated;

-- At every sign-in, and as an email is confirmed. It never stands in the way of signing in: a
-- claim that fails is a warning in the log, and the next sign-in tries again.
create function public.handle_user_legacy() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if exists (select 1 from public.legacy_accounts where claimed_at is null) then
    begin
      perform public.claim_legacy_accounts(new.id, new.email, new.email_confirmed_at is not null);
    exception when others then
      raise warning 'claim_legacy_accounts for % failed: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.handle_user_legacy() from public, anon, authenticated;

-- Named to follow on_auth_user_created, which makes the profile a bookmark belongs to.
create trigger on_auth_user_legacy
  after insert or update of last_sign_in_at, email_confirmed_at on auth.users
  for each row execute function public.handle_user_legacy();
