-- A guest registers a device only through the site, which limits each caller by address (the
-- October 17 audit, finding 35). The site calls as guest_registrar, a role that may execute this
-- one function and nothing else, with a key of its own (deployment/coolify/role-key.mjs), so the
-- web never holds the service role. anon no longer calls the function, so one client cannot spend
-- the hour's guest devices for everyone; the global cap in notification_guest_admission stays as
-- the backstop. A signed-in account still registers its own devices directly. A guest keeps
-- managing its device with its secret: set_notification_device, remove_notification_device and
-- send_test_notification stay anon's.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'guest_registrar') then
    create role guest_registrar nologin noinherit;
  end if;
end
$$;
-- PostgREST switches to it from the key's role claim.
grant guest_registrar to authenticator;
grant usage on schema public to guest_registrar;
grant execute on function
  public.register_notification_device(text, text, text, jsonb, text, text, text, boolean, uuid, text)
to guest_registrar;
revoke execute on function
  public.register_notification_device(text, text, text, jsonb, text, text, text, boolean, uuid, text)
from anon;
