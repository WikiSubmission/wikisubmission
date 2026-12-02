-- The person who asked for edit access is told the answer, never who gave it: a decision's
-- message says Approved or Declined (or the decider's own note), a grant Granted and a revoke Taken
-- back; and their own record, their grants and their requests leave the decider's name out. A
-- developer and above reading someone else's still see who took each step, for accountability.
-- Each function is rewritten from its own definition, so the rest of its body stays.

do $$
declare
  def text;
  fix text[];
  fn text;
begin
  for fn, fix in
    select * from (values
      ('public.decide_contribution_request', array[
        $a$case when v_note <> '' then v_note else 'Approved by ' || who || '.' end$a$,
        $b$case when v_note <> '' then v_note else 'Approved.' end$b$]),
      ('public.decide_contribution_request', array[
        $a$'Declined' || case when v_note <> '' then ': ' || v_note else ' by ' || who || '.' end$a$,
        $b$'Declined' || case when v_note <> '' then ': ' || v_note else '.' end$b$]),
      ('public.grant_contribution', array[
        $a$'Granted by ' || public.person_name((select auth.uid())) || '.'$a$,
        $b$'Granted.'$b$]),
      ('public.revoke_contribution', array[
        $a$else 'Taken back by ' || public.person_name((select auth.uid())) || '.' end$a$,
        $b$else 'Taken back.' end$b$]),
      ('public.contribution_history', array[
        $a$else public.person_name(e.actor) end,$a$,
        $b$when whose = (select auth.uid()) then null
      else public.person_name(e.actor) end,$b$]),
      ('public.contribution_access', array[
        $a$case when g.granted_by is not null then public.person_name(g.granted_by) end$a$,
        $b$case when g.granted_by is not null and whose <> (select auth.uid())
      then public.person_name(g.granted_by) end$b$]),
      ('public.contribution_request_list', array[
        $a$case when r.decided_by is not null then public.person_name(r.decided_by) end$a$,
        $b$case when r.decided_by is not null and (p_everyone or whose <> (select auth.uid()))
      then public.person_name(r.decided_by) end$b$])
    ) as f (fn, fix)
  loop
    select pg_get_functiondef(fn::regproc) into def;
    if position(fix[1] in def) = 0 then
      raise exception '% does not say what this rewrites', fn;
    end if;
    execute replace(def, fix[1], fix[2]);
  end loop;
end;
$$;
