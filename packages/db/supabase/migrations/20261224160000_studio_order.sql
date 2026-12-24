-- Existing collections keep their numbered sequences. A new one opens with its latest work.
alter table public.studio_albums add column sort_by text not null default 'custom'
  check (sort_by in ('name','newest','oldest','custom'));
alter table public.studio_albums alter column sort_by set default 'newest';
grant select (sort_by) on public.studio_albums to anon;

create function public.sort_studio_album(p_id uuid, p_sort text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  update public.studio_albums set sort_by = p_sort where id = p_id;
end $$;
revoke all on function public.sort_studio_album(uuid,text) from public, anon, authenticated;
grant execute on function public.sort_studio_album(uuid,text) to authenticated;

-- One list keeps the places of categories that have no live files yet.
create table public.studio_order (
  id text primary key check (id = 'studio'),
  shelves text[] not null check (cardinality(shelves) = 8 and array_ndims(shelves) = 1
    and shelves @> array['footage','photo','graphic','music','sound','template','community','archives'])
);
alter table public.studio_order enable row level security;
revoke all on public.studio_order from anon, authenticated;
grant select on public.studio_order to anon, authenticated, drift_reader;
grant all on public.studio_order to service_role;
create policy "Anyone sees the Studio order" on public.studio_order for select to anon, authenticated using (true);
create trigger studio_order_record_changes after insert or delete or update on public.studio_order
  for each row execute function public.record_content_change();
create trigger studio_order_raise_revision after insert or delete or update on public.studio_order
  for each row execute function public.raise_content_revision();
create trigger studio_order_refuse_truncate before truncate on public.studio_order
  for each statement execute function public.refuse_content_truncate();

create function public.order_studio_shelves(p_shelves text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  insert into public.studio_order(id,shelves) values ('studio',p_shelves)
    on conflict(id) do update set shelves=excluded.shelves;
end $$;
revoke all on function public.order_studio_shelves(text[]) from public, anon, authenticated;
grant execute on function public.order_studio_shelves(text[]) to authenticated;
