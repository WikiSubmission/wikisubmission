-- A personal message reaches only the devices that were its owner's when it was written. The
-- worker plans each fresh message (the last day's) for every device its owner has, and a device
-- is told each message once; but a device that becomes the owner's later (signing in on a phone,
-- or a new build whose token opens a row of its own) took the whole last day again, and someone
-- signing back in heard their edit access news a second time. A device now keeps when it became
-- its present owner's, and the worker plans a message only for a device owned before it.

alter table public.notification_devices add column owned_since timestamptz not null default now();
comment on column public.notification_devices.owned_since is 'When the device became its present owner''s, or a guest''s: a personal message written before it is not planned for it.';
update public.notification_devices set owned_since = created_at;

-- Registering stamps the time whenever the device changes hands (a guest signing in, an account
-- signing out, another account); the rest of the function stays as it was.
do $$
declare
  def text := pg_get_functiondef('public.register_notification_device(text, text, text, jsonb, text, text, text, boolean, uuid, text)'::regprocedure);
  fix text := '    user_id = me,';
begin
  if position(fix in def) = 0 then
    raise exception 'register_notification_device does not say what this rewrites';
  end if;
  execute replace(def, fix,
    '    owned_since = case when d.user_id is distinct from me then now() else d.owned_since end,'
    || chr(10) || fix);
end;
$$;
