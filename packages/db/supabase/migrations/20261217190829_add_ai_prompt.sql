-- The first save of a prompt the code has added since: an admin's words become its row. The table
-- itself stays closed to inserts from the browser, and a prompt that has a row is left as it is,
-- since a save over one goes through the stamp the editor read.
create function public.add_ai_prompt(p_id text, p_title text, p_body text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if public.has_role('admin') is not true then
    raise exception 'only an admin changes the AI prompts' using errcode = '42501';
  end if;
  insert into public.ai_prompts (id, title, body) values (p_id, p_title, p_body)
  on conflict (id) do nothing;
  return found;
end;
$$;
comment on function public.add_ai_prompt(text, text, text) is 'Adds the row of a prompt that has none, for an admin. False when the prompt already has one, which is left unchanged.';
revoke all on function public.add_ai_prompt(text, text, text) from public, anon, authenticated;
grant execute on function public.add_ai_prompt(text, text, text) to authenticated;
