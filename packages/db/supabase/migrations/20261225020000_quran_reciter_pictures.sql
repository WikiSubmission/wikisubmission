-- A reciter's picture can be drawn as a track's cover is (docs/Features/quran-data.md): asked for on the
-- reciter's page, painted by the studio that paints the covers, and kept beside the others to choose
-- from. It goes through the one queue, so the month's limit and the retries hold for it too.
create table public.quran_reciter_pictures (
  id uuid primary key default public.uuid7(),
  reciter text not null references public.quran_reciters(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 2000),
  subject text not null,
  model text not null,
  path text not null unique check (path like reciter || '/%'),
  created_at timestamptz not null default now()
);
create index quran_reciter_pictures_reciter on public.quran_reciter_pictures (reciter, created_at desc);
comment on table public.quran_reciter_pictures is
  'Pictures drawn for a reciter, the one worn named by quran_reciters.picture_path. Runtime data, written by the ai service.';
alter table public.quran_reciter_pictures enable row level security;
revoke all on public.quran_reciter_pictures from anon, authenticated;
grant select on public.quran_reciter_pictures to authenticated;
grant all on public.quran_reciter_pictures to service_role;
create policy "Contributors read reciters' drawn pictures" on public.quran_reciter_pictures for select to authenticated
  using ((select public.has_role('contributor')));

alter table public.music_jobs add column reciter text references public.quran_reciters(id) on delete set null;
create index music_jobs_reciter on public.music_jobs (reciter, created_at desc);
alter table public.music_jobs drop constraint music_jobs_kind_check;
alter table public.music_jobs add constraint music_jobs_kind_check
  check (kind in ('read', 'score', 'take', 'cover', 'sound', 'sample', 'hear', 'reciter'));
alter table public.music_jobs add constraint music_jobs_reciter_check
  check (case when kind = 'reciter' then track_id is null and sound_id is null else reciter is null end);

-- Asks for a picture of a reciter's recitation. One at a time: a second press would pay for another.
create function public.request_quran_reciter_picture(p_reciter text, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  perform 1 from public.quran_reciters where id = p_reciter for update;
  if not found then raise exception 'no such recitation' using errcode = 'P0002'; end if;
  if exists (select from public.music_jobs where reciter = p_reciter and status in ('queued', 'running')) then
    raise exception 'a picture is being drawn';
  end if;
  insert into public.music_jobs (reciter, kind, note, requested_by)
    values (p_reciter, 'reciter', btrim(coalesce(p_note, '')), auth.uid());
end $$;

-- Removes a drawn picture the reciter does not wear, and answers its file for the caller to remove.
create function public.remove_quran_reciter_picture(p_picture uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  picture public.quran_reciter_pictures;
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  select * into picture from public.quran_reciter_pictures where id = p_picture for update;
  if not found then raise exception 'no such picture' using errcode = 'P0002'; end if;
  if exists (select from public.quran_reciters where picture_path = picture.path) then
    raise exception 'the picture a reciter wears stays';
  end if;
  delete from public.quran_reciter_pictures where id = p_picture;
  return picture.path;
end $$;
revoke all on function public.request_quran_reciter_picture(text, text), public.remove_quran_reciter_picture(uuid) from public, anon;
grant execute on function public.request_quran_reciter_picture(text, text), public.remove_quran_reciter_picture(uuid) to authenticated, service_role;

-- Hands out a reciter's picture as it does a cover.
CREATE OR REPLACE FUNCTION public.claim_music_job(p_dollars numeric, p_width integer DEFAULT 2, p_stale_minutes integer DEFAULT 20)
 RETURNS music_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  state jsonb;
  job public.music_jobs;
begin
  perform pg_advisory_xact_lock(hashtext('claim_music_job'));
  update public.music_jobs set status = 'failed', finished_at = now(), detail = 'Interrupted: the service stopped while it ran.'
    where status = 'running' and started_at < now() - make_interval(mins => greatest(p_stale_minutes, 1));
  state := public.music_studio_state();
  select j.* into job from public.music_jobs j
    where j.status = 'queued' and (coalesce(j.track_id, j.sound_id) is not null or j.reciter is not null)
      and (j.kind in ('take', 'sample', 'hear') or (state->>'dollars')::numeric + p_dollars <= (state->>'monthly_dollars')::numeric)
      and (j.kind not in ('score', 'take') or not exists (select 1 from public.music_jobs r
        where r.track_id = j.track_id and r.status = 'running' and r.kind in ('read', 'score')))
      and (j.kind not in ('sound', 'sample') or not exists (select 1 from public.music_jobs r
        where r.sound_id = j.sound_id and r.status = 'running' and r.kind in ('sound', 'hear')))
      and (j.kind not in ('take', 'sample')
        or (select count(*) from public.music_jobs r where r.status = 'running' and r.kind in ('take', 'sample')) < p_width)
    order by j.created_at, j.id for update of j skip locked limit 1;
  if job.id is null then return null; end if;
  update public.music_jobs set status = 'running', started_at = now(), detail = '',
      cost_usd = case when kind in ('take', 'sample', 'hear') then 0 else p_dollars end,
      -- As long as the studio's sampleOf makes one.
      seconds = case when kind = 'sample' then 30 when kind = 'take' then (select public.music_score_seconds(p.score)
        from public.music_pieces p where p.track_id = job.track_id) else 0 end
    where id = job.id returning * into job;
  if job.kind in ('score', 'take') then perform public.vary_music_piece(job.track_id); end if;
  return job;
end $function$
;

-- Keeps what was drawn, and shows it at once where no reader hears the recitation yet.
CREATE OR REPLACE FUNCTION public.finish_music_job(p_id uuid, p_status text, p_detail text, p_seconds numeric DEFAULT 0, p_cost numeric DEFAULT 0, p_made jsonb DEFAULT NULL::jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  job public.music_jobs;
  live boolean;
begin
  if p_status not in ('done', 'failed') then raise exception 'a job finishes done or failed'; end if;
  select * into job from public.music_jobs where id = p_id for update;
  if job.id is null then return false; end if;
  update public.music_jobs set seconds = greatest(coalesce(p_seconds, 0), 0), cost_usd = greatest(coalesce(p_cost, 0), 0) where id = p_id;
  if job.status <> 'running' then return false; end if;
  update public.music_jobs set status = p_status, detail = left(coalesce(p_detail, ''), 4000), finished_at = now() where id = p_id;
  if p_status = 'failed' or p_made is null then return true; end if;
  -- Removed while it ran: what it used is counted, and what it made has nowhere to go.
  if coalesce(job.track_id, job.sound_id) is null and job.reciter is null then return false; end if;
  select published into live from public.music_tracks where id = job.track_id;
  case job.kind
  when 'read' then
    update public.music_tracks t set title = p_made->>'title', slug = public.music_free_slug('music_tracks', p_made->>'slug')
      from public.music_pieces p where p.track_id = t.id and t.id = job.track_id and t.title = p.titled and not t.published;
    update public.music_pieces set titled = null,
      brief = p_made->>'brief', sung = coalesce(sung, (p_made->>'sung')::boolean),
      passage_from = coalesce(passage_from, p_made->>'from'), passage_to = coalesce(passage_to, p_made->>'to')
      where track_id = job.track_id;
    insert into public.music_jobs (track_id, kind, note, requested_by) values (job.track_id, 'score', job.note, job.requested_by);
  when 'score' then
    -- Asked for a voice, or for none, a score settles whether the piece is sung.
    -- Words a person gave go by what it sings, or those of an earlier draft would be sung again.
    update public.music_pieces set score = p_made, sung = public.music_score_sung(p_made),
      words = case when words = '' then '' else public.music_score_words(p_made) end where track_id = job.track_id;
    -- Words a person changed were in the score this one was written from; it brings its own.
    update public.music_tracks set lyrics = '' where id = job.track_id and not published;
  when 'sound' then
    update public.music_sounds set
      description = p_made->>'description',
      wanted = array(select jsonb_array_elements_text(p_made->'wanted')),
      refused = array(select jsonb_array_elements_text(p_made->'refused')),
      tempo_low = (p_made->>'tempo_low')::integer, tempo_high = (p_made->>'tempo_high')::integer,
      look = p_made->>'look'
    where id = job.sound_id;
    insert into public.music_jobs (sound_id, kind, note, requested_by)
      select job.sound_id, 'sample', job.note, job.requested_by from generate_series(1, job.takes);
  when 'sample', 'hear' then
    -- What a person brings is what the sound should be, so it is kept without being asked about.
    insert into public.music_samples (id, sound_id, added, kept, note, styles, plan, model, song_id, audio_path, seconds, peaks)
      values ((p_made->>'id')::uuid, job.sound_id, job.kind = 'hear', job.kind = 'hear',
        job.note, array(select jsonb_array_elements_text(p_made->'styles')), p_made->'plan', p_made->>'model', p_made->>'song_id',
        p_made->>'audio_path', (p_made->>'seconds')::numeric,
        array(select x::smallint from jsonb_array_elements_text(coalesce(p_made->'peaks', '[]')) x));
    if job.kind = 'hear' then
      insert into public.music_jobs (sound_id, kind, takes, requested_by) values (job.sound_id, 'sound', 2, job.requested_by)
        on conflict (sound_id) where kind = 'sound' and status = 'queued' do nothing;
    end if;
  when 'reciter' then
    insert into public.quran_reciter_pictures (reciter, note, subject, model, path)
      values (job.reciter, job.note, p_made->>'subject', p_made->>'model', p_made->>'path');
    -- Readers keep the picture they know until a person chooses another.
    update public.quran_reciters set picture_path = p_made->>'path' where id = job.reciter and not published;
    if found then
      update public.studio_albums al set picture_path = p_made->>'path'
        from public.quran_reciter_albums s where s.reciter = job.reciter and al.id = s.album;
    end if;
  when 'cover' then
    insert into public.music_covers (track_id, note, subject, model, path)
      values (job.track_id, job.note, p_made->>'subject', p_made->>'model', p_made->>'path');
    if not live then update public.music_tracks set cover_path = p_made->>'path' where id = job.track_id; end if;
  else
    insert into public.music_takes (id, track_id, from_take, note, plan, score, model, song_id, audio_path, seconds, peaks)
      values ((p_made->>'id')::uuid, job.track_id, job.take_id, job.note, p_made->'plan', p_made->'score',
        p_made->>'model', p_made->>'song_id', p_made->>'audio_path', (p_made->>'seconds')::numeric,
        array(select x::smallint from jsonb_array_elements_text(coalesce(p_made->'peaks', '[]')) x));
    if not live then update public.music_pieces set take_id = (p_made->>'id')::uuid,
      sung = public.music_score_sung(p_made->'score') where track_id = job.track_id; end if;
  end case;
  return true;
end $function$
;

-- Whose voice it is, a woman's or a man's, said by an editor and never guessed from a name; empty until
-- it is said. The standard picture is drawn by it.
alter table public.quran_reciters add column gender text not null default ''
  check (gender in ('', 'female', 'male'));
comment on column public.quran_reciters.gender is 'female or male, or empty until an editor says. A synthetic voice is as it sounds.';
CREATE OR REPLACE FUNCTION public.save_quran_reciter(p_id text, p_patch jsonb, p_fresh boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  k text;
  present boolean;
  held integer;
  needed integer;
  now_published boolean;
  now_in_progress boolean;
begin
  if not public.can_contribute('quran-recitations') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'short_name', 'language', 'position', 'published', 'in_progress', 'gender') then
      raise exception 'no such field: %', k;
    end if;
  end loop;
  select exists (select 1 from public.quran_reciters r where r.id = p_id) into present;
  if present and p_fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not present then
    if not p_fresh then raise exception 'no such recitation' using errcode = 'P0002'; end if;
    insert into public.quran_reciters (id, name, language)
    values (p_id, btrim(p_patch ->> 'name'), coalesce(p_patch ->> 'language', 'arabic'));
  end if;
  select
    case when p_patch ? 'published' then (p_patch ->> 'published')::boolean else r.published end,
    case when p_patch ? 'in_progress' then (p_patch ->> 'in_progress')::boolean else r.in_progress end
    into now_published, now_in_progress
    from public.quran_reciters r where r.id = p_id;
  if not now_published and exists (select 1 from public.quran_reciters r where r.id = p_id and r.is_default) then
    raise exception 'readers start with this recitation';
  end if;
  -- Live needs every verse, or at least one while the recitation is in progress.
  if now_published and (p_patch ? 'published' or p_patch ? 'in_progress') then
    select coalesce(sum(files), 0) into held from public.quran_reciter_files(p_id);
    select count(*) into needed from public.quran_verses;
    if now_in_progress and held < 1 then
      raise exception 'a recitation is live once it has a file';
    elsif not now_in_progress and held < needed then
      raise exception 'a recitation is published once every verse has its file (% of %)', held, needed;
    end if;
  end if;
  update public.quran_reciters r set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else r.name end,
    short_name = case when p_patch ? 'short_name' then btrim(coalesce(p_patch ->> 'short_name', '')) else r.short_name end,
    language = case when p_patch ? 'language' then p_patch ->> 'language' else r.language end,
    position = case when p_patch ? 'position' then (p_patch ->> 'position')::integer else r.position end,
    published = now_published,
    in_progress = now_in_progress,
    gender = case when p_patch ? 'gender' then coalesce(p_patch ->> 'gender', '') else r.gender end
  where r.id = p_id;
  -- Its collection in Studio is marked with the language too.
  if p_patch ? 'language' then
    update public.studio_albums al set language = p_patch ->> 'language'
      from public.quran_reciter_albums s where s.reciter = p_id and al.id = s.album;
  end if;
end
$function$;
