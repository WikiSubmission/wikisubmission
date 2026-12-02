-- A notification's body is a template too: an admin may set the title, the body, or both over the
-- code's defaults. A row with neither is deleted rather than kept.

alter table public.notification_templates alter column title drop not null;
alter table public.notification_templates
  add column body text check (length(btrim(body)) between 1 and 200 and body !~ '[[:cntrl:]]'),
  add constraint notification_templates_something check (title is not null or body is not null);
comment on table public.notification_templates is 'The title and body a stream''s notifications carry, over the defaults the code ships; a part left null, or a row missing, leaves the default in force. Content; read by developers, edited by admins through save_notification_template.';

drop function public.save_notification_template(text, text);

/** An admin sets a stream's title and body; a part left empty returns to the code's default. */
create function public.save_notification_template(
  stream text, title text default null, body text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t text := nullif(btrim(title), '');
  b text := nullif(btrim(body), '');
begin
  if not public.has_role('admin') then
    raise exception 'only an admin edits a notification' using errcode = '42501';
  end if;
  if t is null and b is null then
    delete from public.notification_templates x where x.stream = save_notification_template.stream;
    return;
  end if;
  insert into public.notification_templates as x (stream, title, body)
  values (save_notification_template.stream, t, b)
  on conflict on constraint notification_templates_pkey do update
  set title = excluded.title, body = excluded.body
  where x.title is distinct from excluded.title or x.body is distinct from excluded.body;
end;
$$;

revoke all on function public.save_notification_template(text, text, text) from public, anon, authenticated;
grant execute on function public.save_notification_template(text, text, text) to authenticated, service_role;
