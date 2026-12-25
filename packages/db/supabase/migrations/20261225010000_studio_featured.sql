-- What leads Studio's front (docs/Features/studio.md, Featured): files and collections, in one order.
-- Until someone sets an order by hand the last one featured leads, and one featured after that leads
-- too, since it has no place yet.
create table public.studio_featured (
  id uuid primary key default public.uuid7(),
  asset uuid unique references public.studio_assets(id) on delete cascade,
  album uuid unique references public.studio_albums(id) on delete cascade,
  place integer check (place > 0),
  featured_at timestamptz not null default now(),
  check (num_nonnulls(asset, album) = 1)
);
alter table public.studio_featured enable row level security;
revoke all on public.studio_featured from anon, authenticated;
grant select on public.studio_featured to anon, authenticated, drift_reader;
grant all on public.studio_featured to service_role;
create policy "Contributors see what Studio features" on public.studio_featured for select to authenticated
  using ((select public.has_role('contributor')));
-- What was unlisted after it was featured is on no list, so a guest does not learn of it here.
create policy "Guests see what Studio features live" on public.studio_featured for select to anon
  using (exists (select from public.studio_assets a
    where a.state = 'review' and (a.id = studio_featured.asset or a.album = studio_featured.album)));
create trigger studio_featured_record_changes after insert or delete or update on public.studio_featured
  for each row execute function public.record_content_change();
create trigger studio_featured_raise_revision after insert or delete or update on public.studio_featured
  for each row execute function public.raise_content_revision();
create trigger studio_featured_refuse_truncate before truncate on public.studio_featured
  for each statement execute function public.refuse_content_truncate();

-- Features a live file or a collection with one, or lets it go. An Undo gives back the place and
-- the date it had.
create function public.feature_in_studio(p_id uuid, p_featured boolean,
  p_place integer default null, p_at timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  if not p_featured then
    delete from public.studio_featured where asset = p_id or album = p_id;
    return;
  end if;
  if not exists (select from public.studio_assets
      where state = 'review' and (id = p_id or album = p_id)) then
    raise check_violation using message = 'only what is live is featured';
  end if;
  insert into public.studio_featured (asset, album, place, featured_at)
    select a.id, null::uuid, p_place, coalesce(p_at, now()) from public.studio_assets a where a.id = p_id
    union all
    select null::uuid, al.id, p_place, coalesce(p_at, now()) from public.studio_albums al where al.id = p_id
    on conflict do nothing;
end $$;
revoke all on function public.feature_in_studio(uuid, boolean, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.feature_in_studio(uuid, boolean, integer, timestamptz) to authenticated;

-- Sets the order by hand, first to last. With none named, the order is by date again.
create function public.order_studio_featured(p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  update public.studio_featured f set place = o.place
    from (select s.id, i.place::integer
      from public.studio_featured s
      left join unnest(p_ids) with ordinality i(id, place) on i.id = s.id) o
    where o.id = f.id and f.place is distinct from o.place;
end $$;
revoke all on function public.order_studio_featured(uuid[]) from public, anon, authenticated;
grant execute on function public.order_studio_featured(uuid[]) to authenticated;
