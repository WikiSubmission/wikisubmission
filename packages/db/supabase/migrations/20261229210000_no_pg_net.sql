-- pg_net goes from a database that has it. No migration made it: the database image's first start
-- did, and the drift check has named it every week since. Nothing here calls it, since the
-- scheduled services run from their own containers (functions/README.md), and its two request
-- functions arrive as security definer and granted to the browser roles, which
-- `check-privileges.sql` refuses. So it is removed, not adopted.
--
-- A database without it, the local one among them, is left as it is. One where something still
-- sends a request through it stops here with the caller named, since the drop alone would not:
-- a function's body and a webhook's trigger hold no dependency on the extension.

do $$
declare
  callers text;
  jobs text;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    return;
  end if;

  select string_agg(found.what, '; ' order by found.what) into callers
  from (
    -- A database webhook is a trigger on the stack's relay function.
    select format('the trigger %s on %s', t.tgname, t.tgrelid::regclass) as what
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    join pg_namespace n on n.oid = p.pronamespace
    where not t.tgisinternal and n.nspname = 'supabase_functions' and p.proname = 'http_request'
    union all
    -- A function that names one of its calls. The stack's own, which only relay and grant, live
    -- in the schemas left out.
    select format('the function %s', p.oid::regprocedure)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('net', 'supabase_functions', 'extensions', 'pg_catalog', 'information_schema')
      and p.prosrc ~* '\mnet\.(http_|_http)'
  ) found;

  -- A scheduled job, where the scheduler is installed.
  if to_regclass('cron.job') is not null then
    execute $jobs$
      select string_agg(format('the scheduled job %s', coalesce(jobname, jobid::text)), '; ')
      from cron.job where command ~* '\mnet\.(http_|_http)'
    $jobs$ into jobs;
  end if;

  callers := concat_ws('; ', callers, jobs);
  if callers <> '' then
    raise exception 'pg_net is still called by %. Remove the caller first, or keep the extension in a migration that makes it.', callers;
  end if;

  drop extension pg_net;
end
$$;
