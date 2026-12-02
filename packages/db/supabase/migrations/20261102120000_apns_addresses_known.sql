-- The old push service (WikiSubmission/wikisubmission-push-notifications) still holds the APNs
-- token of every phone that ran the old app. A phone that updates to this app keeps its token and
-- registers it here, so the old service would send the same prayer and the same verse a second
-- time. Before it queues, the old service asks this, with the anon key, which of its tokens are
-- registered here, and retires those on its side. A token lets no one send without Apple's key,
-- and this says only whether one is here, never whose it is or what it chose.
create or replace function public.apns_addresses_known(p_addresses text[]) returns setof text
  language sql stable security definer set search_path = '' as $$
  select d.address from public.notification_devices d
  where d.kind = 'apns' and d.address = any(p_addresses)
$$;
revoke all on function public.apns_addresses_known(text[]) from public;
grant execute on function public.apns_addresses_known(text[]) to anon, authenticated, service_role;
comment on function public.apns_addresses_known(text[]) is
  'Which of these APNs tokens a device here carries, for the old push service to retire on its side.';
