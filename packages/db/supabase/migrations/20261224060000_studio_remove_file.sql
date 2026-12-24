-- A Studio file can be removed for good: its bytes first, then its record. A live one is taken
-- down before that, so what a visitor may be using never goes in one press.
create function public.remove_studio_asset(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  kept boolean := false;
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  if exists (select from public.studio_assets where id = p_id and state = 'review') then
    raise exception 'It is live' using errcode = '55000';
  end if;
  -- The record is what a file is found by, so it stays until the file is gone.
  if to_regclass('storage.objects') is not null then
    select exists (select from storage.objects where bucket_id = 'studio' and name = p_id::text)
      into kept;
  end if;
  if kept then raise exception 'Its file is still kept' using errcode = '23503'; end if;
  delete from public.studio_assets where id = p_id;
end $$;
revoke all on function public.remove_studio_asset(uuid) from public, anon, authenticated;
grant execute on function public.remove_studio_asset(uuid) to authenticated;

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  create policy "Editors remove Studio files" on storage.objects for delete to authenticated
    using (bucket_id = 'studio' and (select public.can_contribute('studio'))
      and exists (select from public.studio_assets a where a.id::text = name
        and a.state <> 'review'));
end $$;
