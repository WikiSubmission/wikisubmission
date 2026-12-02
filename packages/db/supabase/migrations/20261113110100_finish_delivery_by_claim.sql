-- The worker finished a delivery with its own update, guarded by the claim it held, while this
-- function, which the checks exercise, had no such guard: a worker whose claim had gone stale and
-- been taken again could have finished the other's send through it. The function takes the claim
-- now and the worker calls it, so the rule the check proves is the one production runs.
drop function public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb);

/**
 * How a send went: sent, back to pending at p_retry_at, missed, failed, or cancelled. Only the
 * claim that is still the delivery's own (p_claimed_at, as claim_notification_deliveries returned
 * it) finishes it; false when it was finished or claimed again meanwhile.
 */
create function public.finish_notification_delivery(
  p_delivery uuid, p_claimed_at timestamptz, p_outcome text, p_error text default null,
  p_retry_at timestamptz default null, p_payload jsonb default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.notification_deliveries d set
    status = case when p_outcome = 'retry' then 'pending' else p_outcome end,
    next_attempt_at = p_retry_at,
    last_error = p_error,
    payload = coalesce(p_payload, d.payload),
    sent_at = case when p_outcome = 'sent' then now() else d.sent_at end,
    claimed_at = null
  where d.id = p_delivery and d.status = 'sending' and d.claimed_at = p_claimed_at;
  get diagnostics n = row_count;
  return n = 1;
end;
$$;

revoke all on function
  public.finish_notification_delivery(uuid, timestamptz, text, text, timestamptz, jsonb)
from public, anon, authenticated;
grant execute on function
  public.finish_notification_delivery(uuid, timestamptz, text, text, timestamptz, jsonb)
to service_role;
