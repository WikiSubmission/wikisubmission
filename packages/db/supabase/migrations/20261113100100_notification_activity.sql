-- The dashboard's Activity, grouped by the database. The page took the newest 500 deliveries and
-- grouped them itself, so a send to more devices than that filled the page with one notification,
-- cut short, and its counts were of the rows read, not of the send.

-- A notification's deliveries are found by their key: here, and for an announcement's counts.
create index notification_deliveries_key on public.notification_deliveries (key);

/**
 * The latest notifications, one row each however many devices it went to, newest due first: a
 * planned one's deliveries share a key (the stream and its day), and a test stands alone, keyed
 * test: and its id. Each row counts all of its deliveries, by status, by the people and the guests'
 * devices they went to, and by the reason any failed; says when the first and the last were due
 * and, of those sent, the most seconds any went past its own time; and names its first hundred
 * devices. p_status narrows the deliveries counted to one status. The worker keeps a month of
 * deliveries, so that is as far back as this reads. Runs as its caller: a developer reads the
 * deliveries and the devices, and anyone else gets no row.
 */
create function public.notification_activity(p_status text default null, p_limit integer default 100)
returns table (
  key text, stream text, test boolean, due timestamptz, last_due timestamptz, late double precision,
  title text, body text, devices integer, people integer, guests integer, counts jsonb, errors jsonb,
  sample jsonb
)
language sql stable security invoker set search_path = '' as $$
  with grouped as (
    select d.test,
      case when d.test then d.id end as one,
      case when not d.test then d.key end as planned,
      min(d.stream) as stream,
      min(d.due_at) as due,
      max(d.due_at) as last_due,
      max(greatest(0, extract(epoch from d.sent_at - d.due_at))) filter (where d.status = 'sent') as late,
      count(*)::integer as devices,
      jsonb_strip_nulls(jsonb_build_object(
        'pending', nullif(count(*) filter (where d.status = 'pending'), 0),
        'sending', nullif(count(*) filter (where d.status = 'sending'), 0),
        'sent', nullif(count(*) filter (where d.status = 'sent'), 0),
        'missed', nullif(count(*) filter (where d.status = 'missed'), 0),
        'failed', nullif(count(*) filter (where d.status = 'failed'), 0),
        'cancelled', nullif(count(*) filter (where d.status = 'cancelled'), 0))) as counts
    from public.notification_deliveries d
    where (select public.has_role('developer')) and (p_status is null or d.status = p_status)
    group by 1, 2, 3
    order by max(d.due_at) desc, 3, 2
    limit least(greatest(coalesce(p_limit, 100), 1), 500)
  )
  select coalesce(g.planned, 'test:' || g.one::text), g.stream, g.test, g.due, g.last_due,
    g.late::double precision, w.title, w.body, g.devices, s.people, s.guests, g.counts,
    coalesce(e.errors, '{}'::jsonb), coalesce(s.sample, '[]'::jsonb)
  from grouped g
  cross join lateral (
    select d.payload->>'title' as title, d.payload->>'body' as body
    from public.notification_deliveries d
    where (d.id = g.one or (not d.test and d.key = g.planned))
      and (p_status is null or d.status = p_status)
    order by d.due_at desc, d.id
    limit 1
  ) w
  cross join lateral (
    select count(distinct v.user_id)::integer as people,
      (count(*) filter (where v.user_id is null))::integer as guests,
      jsonb_agg(jsonb_build_object('id', m.id, 'device', m.device_id, 'label', v.label, 'owner', v.user_id)
        order by m.place) filter (where m.place <= 100) as sample
    from (
      select d.id, d.device_id, row_number() over (order by d.due_at, d.id) as place
      from public.notification_deliveries d
      where (d.id = g.one or (not d.test and d.key = g.planned))
        and (p_status is null or d.status = p_status)
    ) m
    join public.notification_devices v on v.id = m.device_id
  ) s
  cross join lateral (
    select jsonb_object_agg(x.last_error, x.n) as errors
    from (
      select d.last_error, count(*) as n
      from public.notification_deliveries d
      where (d.id = g.one or (not d.test and d.key = g.planned))
        and (p_status is null or d.status = p_status)
        and d.last_error is not null
      group by d.last_error
    ) x
  ) e
  order by g.last_due desc, 1;
$$;
revoke all on function public.notification_activity(text, integer) from public, anon, authenticated;
grant execute on function public.notification_activity(text, integer) to authenticated, service_role;
