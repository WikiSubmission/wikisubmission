-- A few runs of each worker, the newest of each failed, so the dashboard's run lists, their
-- detail pages and the status tiles' failure counts have something to show. Each is known by
-- its start time, so a second load adds none.
insert into public.quran_suggestion_runs (started_at, finished_at, ok, written, error, detail, model, prompt_version)
select v.started_at, v.started_at + interval '40 seconds', v.ok, v.written, v.error, v.detail, 'fixture', 'fixture'
from (values
  (timestamptz '2026-09-01 03:00:00+00', true, 20, null, '[]'::jsonb),
  (timestamptz '2026-09-02 03:00:00+00', true, 20, null, '["today-2: the verse does not say what the card claims"]'::jsonb),
  (timestamptz '2026-09-03 03:00:00+00', false, 0, 'fixture: 3 of 20 cards were rejected, so nothing was published', '["themes-1: no verse given", "prophets-4: the title repeats another card", "questions-2: the answer is not in the verse"]'::jsonb)
) as v(started_at, ok, written, error, detail)
where not exists (select 1 from public.quran_suggestion_runs r where r.started_at = v.started_at);

insert into public.ai_runs (started_at, finished_at, ok, sources, documents_seen, documents_changed, documents_removed, passages_embedded, error, detail)
select v.started_at, v.started_at + interval '2 minutes', v.ok, v.sources, v.seen, v.changed, 0, v.embedded, v.error, v.detail
from (values
  (timestamptz '2026-09-01 06:00:00+00', true, array['quran', 'appendices'], 152, 152, 7180, null, '[]'::jsonb),
  (timestamptz '2026-09-01 06:30:00+00', true, array['quran', 'appendices'], 152, 0, 0, null, '[]'::jsonb),
  (timestamptz '2026-09-01 07:00:00+00', false, array['recordings'], 12, 0, 0, 'fixture: the transcript host did not answer', '["recordings: fetch failed after 3 tries"]'::jsonb)
) as v(started_at, ok, sources, seen, changed, embedded, error, detail)
where not exists (select 1 from public.ai_runs r where r.started_at = v.started_at);
