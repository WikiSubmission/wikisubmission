-- A saved chat's title, which its owner may change from History (the first question names it).

create or replace function public.rename_ai_conversation(p_conversation uuid, p_title text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = 'insufficient_privilege'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 120 then
    raise exception 'a title is 1 to 120 characters';
  end if;
  update public.ai_conversations
    set title = btrim(regexp_replace(p_title, '\s+', ' ', 'g'))
    where id = p_conversation and user_id = auth.uid();
  if not found then raise exception 'no such conversation'; end if;
end $$;

revoke all on function public.rename_ai_conversation(uuid, text) from public, anon;
grant execute on function public.rename_ai_conversation(uuid, text) to authenticated;
