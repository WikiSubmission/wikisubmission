-- No one from the old site comes in with a role (the October 24 audit, item 2): a claim brings an
-- old account's bookmarks to its owner and nothing more. Every profile starts at member, and a
-- role is given from the Members page, as for anyone else. The staged role goes with it.
alter table public.legacy_accounts drop column role;

/*
 * Claims every unclaimed old account that is this person's: by email once Auth has confirmed it,
 * or by a Google or Apple identity linked to them. Each bookmark merges as a merge up does, the
 * same verse more than once included: one already kept keeps its note unless it had none, the
 * tags join, and the date is the earliest, since it was kept on the old site first. One
 * the table refuses is left behind, and none past an account's 5,000. Never touches a role.
 * Returns how many bookmarks it kept.
 */
create or replace function public.claim_legacy_accounts(p_user uuid, p_email text, p_confirmed boolean)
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
    update public.legacy_accounts
      set claimed_by = p_user, claimed_at = now(), bookmarks = '[]'
      where id = account.id;
  end loop;
  return kept;
end;
$$;
revoke all on function public.claim_legacy_accounts(uuid, text, boolean) from public, anon, authenticated;
