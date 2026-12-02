-- The deliveries' activity page answered a status filter in seconds: each of its hundred groups
-- found its deliveries with "id = one or key = planned", which no index serves, so with a status
-- the planner walked the status index once a group, three times over. Each lookup is now two,
-- one by the delivery's own id (a test) and one by its key (a planned send), each on its index;
-- on a month of 155,000 deliveries, Sent fell from 1.7 seconds to 0.13 and Failed from 0.96 to
-- 0.26, every row the same. A group now names its first 25 devices rather than 100, the rest
-- counted, so a page of a hundred groups no longer carries ten thousand devices to the browser.

create or replace function public.notification_activity(p_status text default null, p_limit integer default 100)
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
    from (
      select x.id, x.device_id, x.due_at, x.payload, x.status, x.last_error from public.notification_deliveries x where x.id = g.one
      union all
      select x.id, x.device_id, x.due_at, x.payload, x.status, x.last_error from public.notification_deliveries x where x.key = g.planned and not x.test
    ) d
    where (p_status is null or d.status = p_status)
    order by d.due_at desc, d.id
    limit 1
  ) w
  cross join lateral (
    select count(distinct v.user_id)::integer as people,
      (count(*) filter (where v.user_id is null))::integer as guests,
      jsonb_agg(jsonb_build_object('id', m.id, 'device', m.device_id, 'label', v.label, 'owner', v.user_id)
        order by m.place) filter (where m.place <= 25) as sample
    from (
      select d.id, d.device_id, row_number() over (order by d.due_at, d.id) as place
      from (
        select x.id, x.device_id, x.due_at, x.payload, x.status, x.last_error from public.notification_deliveries x where x.id = g.one
        union all
        select x.id, x.device_id, x.due_at, x.payload, x.status, x.last_error from public.notification_deliveries x where x.key = g.planned and not x.test
      ) d
      where (p_status is null or d.status = p_status)
    ) m
    join public.notification_devices v on v.id = m.device_id
  ) s
  cross join lateral (
    select jsonb_object_agg(x.last_error, x.n) as errors
    from (
      select d.last_error, count(*) as n
      from (
        select x.id, x.device_id, x.due_at, x.payload, x.status, x.last_error from public.notification_deliveries x where x.id = g.one
        union all
        select x.id, x.device_id, x.due_at, x.payload, x.status, x.last_error from public.notification_deliveries x where x.key = g.planned and not x.test
      ) d
      where (p_status is null or d.status = p_status)
        and d.last_error is not null
      group by d.last_error
    ) x
  ) e
  order by g.last_due desc, 1;
$$;
