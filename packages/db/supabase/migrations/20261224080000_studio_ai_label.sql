-- A collection carries the AI label only where its keeper says so. It is a choice of the keeper's and
-- not read from the files, each of which says how it was made on its own page.
alter table public.studio_albums add column ai_label boolean not null default false;
grant select (ai_label) on public.studio_albums to anon;

-- Left out, the label stays as it is, so the site deployed before this one goes on saving.
drop function public.save_studio_album(uuid, text, boolean, text, text, text, text);
create function public.save_studio_album(p_id uuid, p_title text, p_open boolean, p_credit text, p_source text, p_rights text, p_terms text, p_ai_label boolean default null)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  was public.studio_albums;
  now_ public.studio_albums;
  changed integer;
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  select * into strict was from public.studio_albums where id = p_id for update;
  update public.studio_albums set title = btrim(p_title), open = p_open, credit = btrim(p_credit),
    source = btrim(p_source), rights = p_rights, terms = btrim(p_terms),
    ai_label = coalesce(p_ai_label, ai_label)
    where id = p_id returning * into now_;
  with said as (
    select a.id, own.own,
      a.credit = was.credit and (was.credit <> '' or own.own) as credits,
      a.source = was.source and (was.source <> '' or own.own) as sources,
      a.rights = was.rights and (was.rights <> 'pending' or own.own) as righted,
      a.terms = was.terms as termed
    from public.studio_assets a
    cross join lateral (select a.uploaded_by in (was.owner, (select auth.uid())) as own) own
    where a.album = p_id
  )
  update public.studio_assets a set
    credit = case when s.credits then now_.credit else a.credit end,
    source = case when s.sources then now_.source else a.source end,
    rights = case when s.righted then now_.rights else a.rights end,
    terms = case when s.termed then now_.terms else a.terms end
  from said s where s.id = a.id and (
    (s.credits and a.credit <> now_.credit) or (s.sources and a.source <> now_.source)
    or (s.righted and a.rights <> now_.rights) or (s.termed and a.terms <> now_.terms));
  get diagnostics changed = row_count;
  return changed;
end $function$;

drop function public.studio_collections(text[], text, text);
create function public.studio_collections(p_states text[] DEFAULT ARRAY['draft'::text, 'review'::text], p_shelf text DEFAULT NULL::text, p_query text DEFAULT ''::text)
 RETURNS TABLE(id uuid, title text, shelf text, open boolean, credit text, source text, rights text, terms text, keeper text, mine boolean, keeps boolean, adds boolean, pieces bigint, firsts uuid[], newest timestamp with time zone, ai_label boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select al.id, al.title, al.shelf, al.open, al.credit, al.source, al.rights, al.terms,
    coalesce(p.display_name, ''), coalesce(al.owner = (select auth.uid()), false), k.keeps,
    k.keeps or (al.open and (select public.can_contribute('studio'))), coalesce(f.pieces, 0), coalesce(f.firsts, '{}'),
    greatest(al.created_at, f.newest), al.ai_label
  from public.studio_albums al
  cross join lateral (select public.studio_keeps(al.id) as keeps) k
  left join public.profiles p on p.id = al.owner
  left join public.studio_fold(p_states, null, p_query) f on f.album = al.id
  where public.has_role('contributor') and (p_shelf is null or al.shelf = p_shelf)
    and (f.pieces > 0 or (p_states @> array['draft','review']
      and (btrim(p_query) = '' or strpos(lower(al.title), lower(btrim(p_query))) > 0)))
$function$;

revoke all on function public.save_studio_album(uuid, text, boolean, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function
  public.save_studio_album(uuid, text, boolean, text, text, text, text, boolean) to authenticated;
revoke all on function public.studio_collections(text[], text, text) from public, anon, authenticated;
grant execute on function public.studio_collections(text[], text, text) to authenticated;
