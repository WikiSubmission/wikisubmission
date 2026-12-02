-- save_library_shelf was recreated with the role check when shelves gained `listed`, which let
-- any contributor arrange the Library's shelves whatever they were granted. It asks the Library's
-- grant again, as every other Library writer does. Rewritten from its own definition with the
-- check swapped, so its body and grants stay as they are.
do $$
declare
  def text;
begin
  select pg_get_functiondef(p.oid) into strict def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname = 'save_library_shelf';
  if position('public.has_role(''contributor'')' in def) = 0 then
    raise exception 'save_library_shelf has no contributor check to replace';
  end if;
  execute replace(def, 'public.has_role(''contributor'')', 'public.can_contribute(''library'')');
end;
$$;
