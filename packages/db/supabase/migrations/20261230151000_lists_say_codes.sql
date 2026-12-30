-- The lists the dashboard links from say each record's code, after what they said before.
drop function public.studio_collections(text[], text, text);
CREATE OR REPLACE FUNCTION public.studio_collections(p_states text[] DEFAULT ARRAY['draft'::text, 'review'::text], p_shelf text DEFAULT NULL::text, p_query text DEFAULT ''::text)
 RETURNS TABLE(id uuid, title text, shelf text, open boolean, credit text, source text, rights text, terms text, keeper text, mine boolean, keeps boolean, adds boolean, pieces bigint, firsts uuid[], newest timestamp with time zone, ai_label boolean, invite_only boolean, invited boolean, code text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select al.id, al.title, al.shelf, al.open, al.credit, al.source, al.rights, al.terms,
    coalesce(p.display_name, ''), coalesce(al.owner = (select auth.uid()), false), k.keeps,
    k.keeps or ((al.open or k.invited) and (select public.can_contribute('studio'))),
    coalesce(f.pieces, 0), coalesce(f.firsts, '{}'), greatest(al.created_at, f.newest), al.ai_label,
    al.invite_only, k.invited, al.code
  from public.studio_albums al
  cross join lateral (select public.studio_keeps(al.id) as keeps, public.studio_invited(al.id) as invited) k
  left join public.profiles p on p.id = al.owner
  left join public.studio_fold(p_states, null, p_query) f on f.album = al.id
  where public.has_role('contributor') and (p_shelf is null or al.shelf = p_shelf)
    and (f.pieces > 0 or (p_states @> array['draft','review']
      and (btrim(p_query) = '' or strpos(lower(al.title), lower(btrim(p_query))) > 0)))
$function$;
revoke all on function public.studio_collections(text[], text, text) from public, anon;
grant execute on function public.studio_collections(text[], text, text) to authenticated, service_role;

drop function public.suggestion_list(integer);
CREATE OR REPLACE FUNCTION public.suggestion_list(p_limit integer DEFAULT 200)
 RETURNS TABLE(id uuid, profile_id uuid, person text, kind text, subject text, title text, body text, status text, answer text, created_at timestamp with time zone, decided_at timestamp with time zone, decided_by text, code text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.has_role('developer') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select s.id, s.profile_id, public.person_name(s.profile_id), s.kind, s.subject, s.title, s.body,
    s.status, s.answer, s.created_at, s.decided_at,
    case when s.decided_by is not null then public.person_name(s.decided_by) end,
    s.code
  from public.suggestions s
  where s.status = 'open' or s.id in (
    select d.id from public.suggestions d where d.status <> 'open'
    order by d.decided_at desc nulls last
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
  )
  order by s.status <> 'open', coalesce(s.decided_at, s.created_at) desc;
end;
$function$;
revoke all on function public.suggestion_list(integer) from public, anon;
grant execute on function public.suggestion_list(integer) to authenticated, service_role;

-- A contributor reads another's published contact as a guest does.
grant select (code) on public.contacts to anon;
-- The content sync reads contacts column by column too.
grant select (code) on public.contacts to drift_reader;
