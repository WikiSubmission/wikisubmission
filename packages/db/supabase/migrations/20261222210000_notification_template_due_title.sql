-- A countdown's template has two more parts. Its title once the event is due, since "coming up"
-- is wrong at the prayer's own time ("Noon prayer begins"). And a greeting set before the noon
-- prayer's title on a Friday at the person's city. An admin may set either over the code's
-- default like the rest.

alter table public.notification_templates
  add column due_title text
    check (length(btrim(due_title)) between 1 and 80 and due_title !~ '[[:cntrl:]]'),
  add column friday_greeting text
    check (length(btrim(friday_greeting)) between 1 and 40 and friday_greeting !~ '[[:cntrl:]]'),
  drop constraint notification_templates_something,
  add constraint notification_templates_something check (
    title is not null or body is not null or due is not null
    or due_title is not null or friday_greeting is not null
  );
comment on table public.notification_templates is 'The words a stream''s notifications carry, over the defaults the code ships: title, body, the title and body once the event is due (due_title, due) and a Friday greeting. A part left null, or a row missing, leaves the default in force. Content; read by developers, edited by admins through save_notification_template.';

drop function public.save_notification_template(text, text, text, text);

/** An admin sets a stream's words; a part left empty returns to the default. */
create function public.save_notification_template(
  p_stream text, p_title text default null, p_body text default null, p_due text default null,
  p_due_title text default null, p_friday_greeting text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t text := nullif(btrim(p_title), '');
  b text := nullif(btrim(p_body), '');
  d text := nullif(btrim(p_due), '');
  dt text := nullif(btrim(p_due_title), '');
  f text := nullif(btrim(p_friday_greeting), '');
begin
  if not public.has_role('admin') then
    raise exception 'only an admin edits a notification' using errcode = '42501';
  end if;
  if t is null and b is null and d is null and dt is null and f is null then
    delete from public.notification_templates x where x.stream = p_stream;
    return;
  end if;
  insert into public.notification_templates as x
    (stream, title, body, due, due_title, friday_greeting)
  values (p_stream, t, b, d, dt, f)
  on conflict on constraint notification_templates_pkey do update
  set title = excluded.title, body = excluded.body, due = excluded.due,
    due_title = excluded.due_title, friday_greeting = excluded.friday_greeting
  where (x.title, x.body, x.due, x.due_title, x.friday_greeting)
    is distinct from
    (excluded.title, excluded.body, excluded.due, excluded.due_title, excluded.friday_greeting);
end;
$$;

revoke all on function public.save_notification_template(text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.save_notification_template(text, text, text, text, text, text)
  to authenticated, service_role;
