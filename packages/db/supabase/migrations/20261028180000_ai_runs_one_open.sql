-- One open indexer run at a time. ai/library/run.ts begins a run by inserting its row, and two
-- that started at once (the hourly schedule's and one started by hand) both read no open run and
-- both went on, embedding the same passages. This index admits one row with no finish time; the
-- second insert fails and that run leaves (ai/library/admission.ts). Every open row but the
-- newest is closed first, as the next run would have closed it, so the index can be made.
update public.ai_runs
  set ok = false, finished_at = now(), error = 'interrupted: the run ended without a record'
  where finished_at is null
    and id <> (select id from public.ai_runs where finished_at is null order by started_at desc limit 1);

create unique index ai_runs_one_open on public.ai_runs ((finished_at is null))
  where finished_at is null;
comment on index public.ai_runs_one_open is 'One run with no finish time: the second of two that start at once leaves.';
