-- A countdown's template has a case beside its title and body: the body sent instead once the
-- event is due ("Now (5:33 AM)"), where a countdown would have nothing left to count. An admin may
-- set it over the code's default like the rest; a row with no part is deleted rather than kept.

alter table public.notification_templates
  add column due text check (length(btrim(due)) between 1 and 200 and due !~ '[[:cntrl:]]'),
  drop constraint notification_templates_something,
  add constraint notification_templates_something
    check (title is not null or body is not null or due is not null);
comment on table public.notification_templates is 'The title, body and If due (the body once the event is due) a stream''s notifications carry, over the defaults the code ships; a part left null, or a row missing, leaves the default in force. Content; read by developers, edited by admins through save_notification_template.';

drop function public.save_notification_template(text, text, text);

/** An admin sets a stream's title, body and If due; a part left empty returns to the default. */
create function public.save_notification_template(
  stream text, title text default null, body text default null, due text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t text := nullif(btrim(title), '');
  b text := nullif(btrim(body), '');
  d text := nullif(btrim(due), '');
begin
  if not public.has_role('admin') then
    raise exception 'only an admin edits a notification' using errcode = '42501';
  end if;
  if t is null and b is null and d is null then
    delete from public.notification_templates x where x.stream = save_notification_template.stream;
    return;
  end if;
  insert into public.notification_templates as x (stream, title, body, due)
  values (save_notification_template.stream, t, b, d)
  on conflict on constraint notification_templates_pkey do update
  set title = excluded.title, body = excluded.body, due = excluded.due
  where x.title is distinct from excluded.title or x.body is distinct from excluded.body
    or x.due is distinct from excluded.due;
end;
$$;

revoke all on function public.save_notification_template(text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_notification_template(text, text, text, text) to authenticated, service_role;
