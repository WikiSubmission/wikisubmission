-- All the files chosen from one collection change together, including files on later pages.
-- The publication constraint still applies. A file moved or put away since the page opened
-- cancels the whole change.
create function public.stand_studio_album(p_id uuid, p_files uuid[], p_live boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  if p_live is null or coalesce(cardinality(p_files),0) = 0 then raise invalid_parameter_value; end if;
  update public.studio_assets set state = case when p_live then 'review' else 'draft' end
    where album=p_id and id=any(p_files) and state=case when p_live then 'draft' else 'review' end;
  get diagnostics changed = row_count;
  if changed <> cardinality(p_files) then raise serialization_failure; end if;
end $$;
revoke all on function public.stand_studio_album(uuid,uuid[],boolean) from public, anon, authenticated;
grant execute on function public.stand_studio_album(uuid,uuid[],boolean) to authenticated;
