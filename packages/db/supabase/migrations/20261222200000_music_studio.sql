-- The music studio (docs/Features/music.md): how the team makes music with ElevenLabs. A track the
-- studio makes is a track like any other, unpublished until a person makes it live; beside it stands
-- a piece, which says how it is made: the line it was asked for in, its sound, its verses and its
-- score. A genre with notes is one the studio writes in, and a sound says how a track is played and
-- how its covers look. A sound is trained by ear: samples of it are recorded, or a recording of ours is
-- listened to, and those kept are what it is heard by and what its tracks take turns following. It has
-- voices the same way, so its tracks are one family and not one track.
-- Everything made is a job the ai service claims (a line read, a score written, a take recorded, a
-- part of a take made again, a cover drawn, a sound drafted, a sample recorded, a recording listened
-- to), its writing held to a month's dollars.
--
-- Notes, sounds and the limit are content, kept in production and logged. Pieces, takes, samples,
-- covers and jobs are runtime.

create table public.music_genre_notes (
  genre_id uuid primary key references public.music_genres (id) on delete cascade,
  instructions text not null default '' check (char_length(instructions) <= 4000),
  words text not null default 'none' check (words in ('none', 'optional', 'required')),
  passage text not null default 'none' check (passage in ('none', 'optional', 'required')),
  seconds integer not null default 180 check (seconds between 10 and 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.music_genre_notes is 'How the music studio writes in a genre: what it is for and how its scores are written, whether it is sung, whether it begins from verses, and how long. A genre without instructions is one the studio does not write in. Content.';

create table public.music_sounds (
  id uuid primary key default public.uuid7(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  inspiration text not null default '' check (char_length(inspiration) <= 1000),
  description text not null default '' check (char_length(description) <= 2000),
  wanted text[] not null default '{}' check (cardinality(wanted) <= 30),
  refused text[] not null default '{}' check (cardinality(refused) <= 30),
  tempo_low integer not null default 70 check (tempo_low between 30 and 220),
  tempo_high integer not null default 110 check (tempo_high between 30 and 220),
  voices text[] not null default '{}' check (cardinality(voices) <= 12),
  look text not null default '' check (char_length(look) <= 1000),
  pattern text not null default 'waves' check (pattern in ('star', 'rings', 'rays', 'petals', 'steps', 'waves')),
  tone text not null default 'indigo' check (tone in ('indigo', 'teal', 'sage', 'amber', 'rose', 'plum')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (tempo_low <= tempo_high)
);
create unique index music_sounds_name on public.music_sounds (lower(btrim(name)));
comment on table public.music_sounds is 'How a track of the music studio is played and how its covers look: the styles wanted and refused, the tempo, the voices, the look, and the drawing it is known by. Content.';
comment on column public.music_sounds.inspiration is 'What the team has in mind, in its own words. Never sent to ElevenLabs, which refuses the names of artists and works; the score''s writer turns it into traits.';
comment on column public.music_sounds.voices is 'Who may sing in it, a line each, "Low baritone: weathered, close"; a track is sung by the one its sound has used least, or the one a person picks.';
comment on column public.music_sounds.look is 'What the covers in this sound share beyond the house look: their palette, light and materials.';

create table public.music_samples (
  id uuid primary key default public.uuid7(),
  sound_id uuid not null references public.music_sounds (id) on delete cascade,
  added boolean not null default false,
  note text not null default '' check (char_length(note) <= 2000),
  styles text[] not null default '{}' check (cardinality(styles) <= 30),
  plan jsonb,
  model text not null,
  song_id text,
  audio_path text not null check (audio_path ~ '^[0-9a-f-]+/[0-9a-f-]+\.(mp3|m4a|aac)$'),
  seconds numeric(6, 1) not null check (seconds > 0),
  peaks smallint[] not null default '{}' check (cardinality(peaks) <= 400),
  kept boolean not null default false,
  let_go boolean not null default false,
  voice text not null default '' check (char_length(voice) <= 300),
  created_at timestamptz not null default now(),
  check (not (kept and let_go)),
  check (voice = '' or not (added or kept or let_go)),
  check (not kept or song_id is not null)
);
create index music_samples_sound on public.music_samples (sound_id, created_at desc);
comment on table public.music_samples is 'What a sound is trained on, the file at music-takes/<audio_path>: half a minute made from its traits, a recording of ours, or one of its voices heard singing. Runtime.';
comment on column public.music_samples.added is 'A recording a person brought, not one the studio made.';
comment on column public.music_samples.styles is 'What it was made of, or what ElevenLabs heard in one brought, which later drafts of the sound read.';
comment on column public.music_samples.voice is 'The voice of its sound sung here by the model, as the sound words it, so that it may be heard; never kept, and nothing is made to follow it. Empty for a sample of the sound itself.';
comment on column public.music_samples.kept is 'Right for the sound. The newest kept plays on the sound''s tile, and each track in it is conditioned on one of them.';

create table public.music_studio (
  id boolean primary key default true check (id),
  monthly_dollars numeric(6, 2) not null default 20 check (monthly_dollars between 0 and 500),
  updated_at timestamptz not null default now()
);
comment on table public.music_studio is 'The most the music studio may spend on Claude''s writing a month, by UTC, one row. The default stands without a row. Content.';

/** A score: an idea, a key, a tempo and one to thirty sections of 3 to 120 seconds, 10 minutes in all. */
create function public.music_score_ok(s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
  total numeric := 0;
begin
  if s is null or jsonb_typeof(s) <> 'object' or coalesce(jsonb_typeof(s->'sections'), '') <> 'array'
    or jsonb_array_length(s->'sections') not between 1 and 30
    or coalesce(jsonb_typeof(s->'idea'), '') <> 'string' or coalesce(jsonb_typeof(s->'key'), '') <> 'string'
    or coalesce(jsonb_typeof(s->'tempo'), '') <> 'number' or (s->>'tempo')::numeric not between 30 and 220 then
    return false;
  end if;
  for e in select x from jsonb_array_elements(s->'sections') x loop
    if jsonb_typeof(e) <> 'object' or coalesce(jsonb_typeof(e->'name'), '') <> 'string'
      or length(btrim(e->>'name')) not between 1 and 100
      or coalesce(jsonb_typeof(e->'seconds'), '') <> 'number' or (e->>'seconds')::numeric not between 3 and 120
      or coalesce(jsonb_typeof(e->'sound'), '') <> 'array' or jsonb_array_length(e->'sound') not between 1 and 12
      or coalesce(jsonb_typeof(e->'words'), '') <> 'array' or jsonb_array_length(e->'words') > 29
      or coalesce(jsonb_typeof(e->'verses'), '') <> 'array' then
      return false;
    end if;
    if exists (select 1 from jsonb_array_elements((e->'sound') || (e->'words') || (e->'verses')) x
      where jsonb_typeof(x) <> 'string' or length(x #>> '{}') > 200) then
      return false;
    end if;
    total := total + (e->>'seconds')::numeric;
  end loop;
  return total between 3 and 600;
end $$;

/** Whether any section of a score has words to sing. */
create function public.music_score_sung(s jsonb) returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(s->'sections') e where jsonb_array_length(e->'words') > 0)
$$;

create table public.music_pieces (
  track_id uuid primary key references public.music_tracks (id) on delete cascade,
  said text not null check (char_length(btrim(said)) between 1 and 2000),
  titled text,
  sound_id uuid references public.music_sounds (id) on delete restrict,
  sample_id uuid references public.music_samples (id) on delete set null,
  voice text not null default '' check (char_length(voice) <= 300),
  brief text not null default '' check (char_length(brief) <= 2000),
  passage_from text references public.quran_verses (verse_id),
  passage_to text references public.quran_verses (verse_id),
  sung boolean,
  words text not null default '' check (char_length(words) <= 4000),
  seconds integer check (seconds between 10 and 600),
  score jsonb check (score is null or public.music_score_ok(score)),
  take_id uuid,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((passage_from is null) = (passage_to is null))
);
create index music_pieces_sound on public.music_pieces (sound_id);
create index music_pieces_sample on public.music_pieces (sample_id);
create index music_pieces_take on public.music_pieces (take_id);
create index music_pieces_from on public.music_pieces (passage_from);
create index music_pieces_to on public.music_pieces (passage_to);
create index music_pieces_by on public.music_pieces (created_by);
comment on table public.music_pieces is 'How a track the studio makes is made: the line it was asked for in, its sound, its verses, and the score its takes are recorded from. Runtime.';
comment on column public.music_pieces.titled is 'The working title taken from the line, which reading the line replaces; null once it is read.';
comment on column public.music_pieces.sample_id is 'The kept sample of its sound it follows, picked by a person or given as it is made.';
comment on column public.music_pieces.voice is 'The voice of its sound it is sung in, the same way; empty until it is given.';
comment on column public.music_pieces.words is 'What a person gave to be sung, word for word; empty where the words are left to the score.';
comment on column public.music_pieces.seconds is 'How long a person asked for; null leaves it to the score.';
comment on column public.music_pieces.take_id is 'The take chosen for the track, and the one listeners hear once it is live.';

create table public.music_takes (
  id uuid primary key default public.uuid7(),
  track_id uuid not null references public.music_pieces (track_id) on delete cascade,
  from_take uuid references public.music_takes (id) on delete set null,
  section integer check (section between 0 and 29),
  note text not null default '' check (char_length(note) <= 2000),
  plan jsonb not null,
  score jsonb not null,
  model text not null,
  song_id text,
  audio_path text not null check (audio_path ~ '^[0-9a-f-]+/[0-9a-f-]+\.mp3$'),
  seconds numeric(6, 1) not null check (seconds > 0),
  peaks smallint[] not null default '{}' check (cardinality(peaks) <= 400),
  let_go boolean not null default false,
  created_at timestamptz not null default now()
);
create index music_takes_track on public.music_takes (track_id, created_at desc);
create index music_takes_from on public.music_takes (from_take);
alter table public.music_pieces add constraint music_pieces_take_fkey
  foreign key (take_id) references public.music_takes (id) on delete set null;
comment on table public.music_takes is 'A recording made from a track''s score, the file at music-takes/<audio_path>, with exactly what was asked of ElevenLabs. Runtime.';
comment on column public.music_takes.note is 'What a person said should change, which later scores in the same sound read.';
comment on column public.music_takes.section is 'The one part made again, where the rest was kept from from_take.';
comment on column public.music_takes.peaks is 'How loud it is from start to end, 0 to 100 in even steps, for its drawing.';

create table public.music_covers (
  id uuid primary key default public.uuid7(),
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 2000),
  subject text not null,
  model text not null,
  path text not null check (path ~ '^tracks/[0-9a-f-]+/[A-Za-z0-9._-]+$'),
  created_at timestamptz not null default now()
);
create index music_covers_track on public.music_covers (track_id, created_at desc);
comment on table public.music_covers is 'A cover drawn for a track, the file at music/<path>, with the scene it was drawn from. The one the track shows is its cover_path. Runtime.';

create table public.music_jobs (
  id uuid primary key default public.uuid7(),
  -- What was made of a track since removed was still paid for, so its jobs stay in the month's count.
  track_id uuid references public.music_tracks (id) on delete set null,
  sound_id uuid references public.music_sounds (id) on delete set null,
  kind text not null check (kind in ('read', 'score', 'take', 'mend', 'cover', 'sound', 'sample', 'voice', 'hear')),
  note text not null default '' check (char_length(note) <= 2000),
  takes integer not null default 0 check (takes between 0 and 4),
  take_id uuid references public.music_takes (id) on delete set null,
  section integer check (section between 0 and 29),
  audio_path text,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  requested_by uuid references auth.users (id) on delete set null,
  seconds numeric(6, 1) not null default 0 check (seconds >= 0),
  cost_usd numeric(10, 4) not null default 0 check (cost_usd >= 0),
  detail text not null default '' check (char_length(detail) <= 4000),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  check (case when kind in ('sound', 'sample', 'voice', 'hear') then track_id is null else sound_id is null end),
  check (kind <> 'mend' or section is not null),
  check (kind <> 'hear' or audio_path is not null)
);
comment on table public.music_jobs is 'What the music studio is asked to make: a line read into a track, a score written, a take recorded, one part of a take made again, a cover drawn, a sound drafted from its inspiration, a sample of it made, one of its voices sung, or a recording brought to it listened to. Claimed by the ai service. Runtime.';
comment on column public.music_jobs.takes is 'For a line or a score, how many takes to ask for once it is written; for a sound, how many samples.';
comment on column public.music_jobs.audio_path is 'The recording brought to a sound, in the music-takes bucket, waiting to be listened to.';
comment on column public.music_jobs.seconds is 'Music counted against the month: held when a take, a sample or a voice is claimed, settled when it ends.';
comment on column public.music_jobs.cost_usd is 'Dollars of Claude''s writing: held when something is to be written, settled when it ends.';
create unique index music_jobs_score on public.music_jobs (track_id) where kind = 'score' and status = 'queued';
create unique index music_jobs_sound on public.music_jobs (sound_id) where kind = 'sound' and status = 'queued';
create index music_jobs_queued on public.music_jobs (created_at) where status = 'queued';
create index music_jobs_track on public.music_jobs (track_id, created_at desc);
create index music_jobs_started on public.music_jobs (started_at);
create index music_jobs_for_sound on public.music_jobs (sound_id);
create index music_jobs_take on public.music_jobs (take_id);
create index music_jobs_by on public.music_jobs (requested_by);

-- Who reads: contributors, as with every track. Who writes: the functions below alone.
do $$
declare
  t text;
begin
  foreach t in array array['music_genre_notes', 'music_sounds', 'music_studio', 'music_pieces', 'music_takes', 'music_samples', 'music_covers', 'music_jobs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Contributors read the studio" on public.%I for select to authenticated using ((select public.has_role(''contributor'')))', t);
  end loop;
  foreach t in array array['music_genre_notes', 'music_sounds', 'music_studio'] loop
    execute format('grant select on public.%I to drift_reader', t);
    execute format('create trigger %I after insert or delete or update on public.%I for each row execute function public.record_content_change()', t || '_record_changes', t);
    execute format('create trigger %I after insert or delete or update on public.%I for each row execute function public.raise_content_revision()', t || '_raise_revision', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.refuse_content_truncate()', t || '_refuse_truncate', t);
  end loop;
  foreach t in array array['music_genre_notes', 'music_sounds', 'music_studio', 'music_pieces'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- The track

/*
 * As it was, but for who a track is by: a recording is added before that is known, and a track is
 * published only once it is.
 */
create or replace function public.save_music_track(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
  track public.music_tracks;
  credited uuid[];
begin
  perform public.music_patch_check(p_patch, array[
    'title', 'slug', 'artists', 'genre_id', 'released', 'lyrics', 'audio_path', 'duration',
    'cover_path', 'rights', 'rights_note', 'published', 'featured'
  ]);
  if p_patch ? 'artists' then
    if jsonb_typeof(p_patch -> 'artists') <> 'array' then raise exception 'artists is a list'; end if;
    select coalesce(array_agg(value::uuid order by n), '{}') into credited
    from jsonb_array_elements_text(p_patch -> 'artists') with ordinality as a(value, n);
    if cardinality(credited) = 0 then raise exception 'a track is by someone'; end if;
    if cardinality(credited) <> (select count(distinct c) from unnest(credited) c) then
      raise exception 'an artist is credited once';
    end if;
  end if;
  if p_id is null then
    insert into public.music_tracks (slug, title)
    values (public.music_free_slug('music_tracks', p_patch ->> 'slug'), btrim(p_patch ->> 'title'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'a track keeps its address';
  end if;
  update public.music_tracks s set
    title = case when p_patch ? 'title' then btrim(p_patch ->> 'title') else s.title end,
    genre_id = case when p_patch ? 'genre_id' then (nullif(p_patch ->> 'genre_id', ''))::uuid
      else s.genre_id end,
    released = case when p_patch ? 'released' then (nullif(p_patch ->> 'released', ''))::date
      else s.released end,
    lyrics = case when p_patch ? 'lyrics' then btrim(p_patch ->> 'lyrics') else s.lyrics end,
    audio_path = case when p_patch ? 'audio_path' then nullif(p_patch ->> 'audio_path', '')
      else s.audio_path end,
    duration = case when p_patch ? 'duration' then (p_patch ->> 'duration')::integer else s.duration end,
    cover_path = case when p_patch ? 'cover_path' then nullif(p_patch ->> 'cover_path', '')
      else s.cover_path end,
    rights = case when p_patch ? 'rights' then nullif(p_patch ->> 'rights', '') else s.rights end,
    rights_note = case when p_patch ? 'rights_note' then btrim(p_patch ->> 'rights_note')
      else s.rights_note end
  where s.id = saved
  returning * into track;
  if track.id is null then raise exception 'no such track' using errcode = 'P0002'; end if;
  if credited is not null then
    delete from public.music_track_artists where track_id = saved;
    insert into public.music_track_artists (track_id, artist_id, position)
    select saved, c, n - 1 from unnest(credited) with ordinality as u(c, n);
  end if;
  -- What a published track needs, checked as it is published and on every change after.
  if coalesce((p_patch ->> 'published')::boolean, track.published) then
    if track.audio_path is null or track.duration is null then
      raise exception 'a track is published once its file is in';
    end if;
    if not exists (select 1 from public.music_track_artists c where c.track_id = saved) then
      raise exception 'a track is by someone';
    end if;
    if track.rights is null then raise exception 'a track is published once its rights are said'; end if;
    if track.rights in ('permission', 'licensed') and btrim(track.rights_note) = '' then
      raise exception 'a permission or a license is named in the note';
    end if;
  elsif coalesce((p_patch ->> 'featured')::boolean, false) then
    raise exception 'a track is featured once it is published';
  end if;
  if p_patch ? 'published' or p_patch ? 'featured' then
    update public.music_tracks set
      published = coalesce((p_patch ->> 'published')::boolean, published),
      -- A track taken down is no longer featured.
      featured = case
        when not coalesce((p_patch ->> 'published')::boolean, published) then false
        else coalesce((p_patch ->> 'featured')::boolean, featured) end
    where id = saved;
  end if;
  return saved;
end
$$;

/** How the studio writes in a genre, only the fields the patch names. */
create function public.save_music_genre_notes(p_genre uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check(p_patch, array['instructions', 'words', 'passage', 'seconds']);
  if not exists (select 1 from public.music_genres where id = p_genre) then raise exception 'no such genre'; end if;
  insert into public.music_genre_notes (genre_id) values (p_genre) on conflict do nothing;
  update public.music_genre_notes set
    instructions = case when p_patch ? 'instructions' then btrim(p_patch->>'instructions') else instructions end,
    words = coalesce(p_patch->>'words', words),
    passage = coalesce(p_patch->>'passage', passage),
    seconds = coalesce((p_patch->>'seconds')::integer, seconds)
  where genre_id = p_genre;
end $$;

/** A sound added (no id) or changed, only the fields the patch names. */
create function public.save_music_sound(p_id uuid, p_patch jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid := p_id;
begin
  perform public.music_patch_check(p_patch, array['name', 'inspiration', 'description', 'wanted', 'refused',
    'tempo_low', 'tempo_high', 'voices', 'look', 'pattern', 'tone']);
  if exists (select 1 from jsonb_array_elements(coalesce(p_patch->'wanted', '[]') || coalesce(p_patch->'refused', '[]')) x
    where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 200) then
    raise exception 'a style is a few words';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_patch->'voices', '[]')) x
    where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 300) then
    raise exception 'a voice is a line';
  end if;
  if saved is null then
    insert into public.music_sounds (name) values (btrim(p_patch->>'name')) returning id into saved;
  end if;
  update public.music_sounds set
    name = case when p_patch ? 'name' then btrim(p_patch->>'name') else name end,
    inspiration = case when p_patch ? 'inspiration' then btrim(p_patch->>'inspiration') else inspiration end,
    description = case when p_patch ? 'description' then btrim(p_patch->>'description') else description end,
    wanted = case when p_patch ? 'wanted' then array(select btrim(x) from jsonb_array_elements_text(p_patch->'wanted') x) else wanted end,
    refused = case when p_patch ? 'refused' then array(select btrim(x) from jsonb_array_elements_text(p_patch->'refused') x) else refused end,
    tempo_low = coalesce((p_patch->>'tempo_low')::integer, tempo_low),
    tempo_high = coalesce((p_patch->>'tempo_high')::integer, tempo_high),
    voices = case when p_patch ? 'voices' then array(select btrim(x) from jsonb_array_elements_text(p_patch->'voices') x) else voices end,
    look = case when p_patch ? 'look' then btrim(p_patch->>'look') else look end,
    pattern = coalesce(p_patch->>'pattern', pattern),
    tone = coalesce(p_patch->>'tone', tone)
  where id = saved;
  if not found then raise exception 'no such sound'; end if;
  return saved;
end $$;

/** A sound with no track is removed; one with tracks stays. */
create function public.remove_music_sound(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if exists (select 1 from public.music_pieces where sound_id = p_id) then
    raise exception 'a sound with tracks stays';
  end if;
  delete from public.music_sounds where id = p_id;
end $$;

/**
 * A track asked for in a line: the track, unpublished and the team's own, and how it is made. What
 * the person chose or the line plainly says (its title, a sound and which of its samples and voices,
 * verses, sung or not, the words, its length) is kept; the rest is left for the line to be read, after which its score, its takes and its
 * cover are asked for.
 */
create function public.start_music_track(p_said text, p_title text, p_slug text, p_artist uuid, p_sound uuid default null,
  p_from text default null, p_to text default null, p_sung boolean default null, p_takes integer default 2,
  p_named boolean default false, p_words text default '', p_seconds integer default null,
  p_sample uuid default null, p_voice text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  track uuid;
begin
  track := public.save_music_track(null, jsonb_build_object('title', p_title, 'slug', p_slug,
    'artists', jsonb_build_array(p_artist), 'rights', 'original'));
  insert into public.music_pieces (track_id, said, titled, sound_id, passage_from, passage_to, sung, words, seconds, created_by)
    values (track, btrim(p_said), case when p_named then null else btrim(p_title) end, p_sound, p_from, coalesce(p_to, p_from),
      p_sung, btrim(p_words), p_seconds, auth.uid());
  if p_sample is not null or p_voice <> '' then
    perform public.save_music_piece(track, jsonb_build_object('sample_id', p_sample, 'voice', p_voice));
  end if;
  insert into public.music_jobs (track_id, kind, takes, requested_by) values (track, 'read', p_takes, auth.uid());
  return track;
end $$;

/**
 * How a track is made, changed: its sound and which of its samples and voices, which are given again
 * where the sound changes and they are not named, verses, whether it is sung and what,
 * length, score, or chosen take.
 */
create function public.save_music_piece(p_track uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check(p_patch, array['sound_id', 'sample_id', 'voice', 'passage_from', 'passage_to', 'sung', 'words', 'seconds', 'score', 'take_id']);
  if (p_patch->>'sung')::boolean and exists (select 1 from public.music_tracks t
    join public.music_genre_notes n on n.genre_id = t.genre_id where t.id = p_track and n.words = 'none') then
    raise exception 'its genre is never sung';
  end if;
  if p_patch ? 'take_id' and not exists (select 1 from public.music_takes
    where id = (p_patch->>'take_id')::uuid and track_id = p_track) then
    raise exception 'no such take';
  end if;
  if p_patch->>'sample_id' is not null and not exists (select 1 from public.music_samples k
    join public.music_pieces p on p.track_id = p_track
    where k.id = (p_patch->>'sample_id')::uuid and k.kept
      and k.sound_id = case when p_patch ? 'sound_id' then (p_patch->>'sound_id')::uuid else p.sound_id end) then
    raise exception 'a track follows a kept sample of its sound';
  end if;
  update public.music_pieces set
    sound_id = case when p_patch ? 'sound_id' then (p_patch->>'sound_id')::uuid else sound_id end,
    sample_id = case when p_patch ? 'sample_id' then (p_patch->>'sample_id')::uuid
      when p_patch ? 'sound_id' and (p_patch->>'sound_id')::uuid is distinct from sound_id then null else sample_id end,
    voice = case when p_patch ? 'voice' then btrim(p_patch->>'voice')
      when p_patch ? 'sound_id' and (p_patch->>'sound_id')::uuid is distinct from sound_id then '' else voice end,
    passage_from = case when p_patch ? 'passage_from' then nullif(p_patch->>'passage_from', '') else passage_from end,
    passage_to = case when p_patch ? 'passage_to' then nullif(p_patch->>'passage_to', '') else passage_to end,
    sung = coalesce((p_patch->>'sung')::boolean, sung),
    words = coalesce(btrim(p_patch->>'words'), words),
    seconds = case when p_patch ? 'seconds' then (p_patch->>'seconds')::integer else seconds end,
    score = case when p_patch ? 'score' then p_patch->'score' else score end,
    take_id = coalesce((p_patch->>'take_id')::uuid, take_id)
  where track_id = p_track;
  if not found then raise exception 'the studio did not make this track'; end if;
end $$;

/**
 * Something asked for on a track: its score written again for a note, with a take of it after; one
 * to four takes of the score as it is; one part of a take made again; or a cover. A score already
 * waiting takes the new note as well as its own.
 */
create function public.request_music_job(p_track uuid, p_kind text, p_note text default '', p_count integer default 1,
  p_take uuid default null, p_section integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  piece public.music_pieces;
  take public.music_takes;
  note constant text := btrim(coalesce(p_note, ''));
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if p_count is null or p_count not between 1 and 4 then raise exception 'one to four at a time'; end if;
  if p_kind = 'cover' then
    if not exists (select 1 from public.music_tracks where id = p_track) then raise exception 'no such track'; end if;
    insert into public.music_jobs (track_id, kind, note, requested_by) values (p_track, 'cover', note, auth.uid());
    return;
  end if;
  select * into piece from public.music_pieces where track_id = p_track for update;
  if piece.track_id is null then raise exception 'the studio did not make this track'; end if;
  if p_kind = 'score' then
    if exists (select 1 from public.music_jobs where track_id = p_track and kind = 'read' and status in ('queued', 'running')) then
      raise exception 'the line is being read';
    end if;
    if piece.brief = '' then
      -- Its line was never read: the reading failed, so it is asked for again, with the note.
      insert into public.music_jobs (track_id, kind, note, takes, requested_by) values (p_track, 'read', note, p_count, auth.uid());
      return;
    end if;
    insert into public.music_jobs (track_id, kind, note, takes, requested_by) values (p_track, 'score', note, p_count, auth.uid())
      on conflict (track_id) where kind = 'score' and status = 'queued'
      do update set note = left(btrim(music_jobs.note || E'\n' || excluded.note, E' \n'), 2000), requested_by = excluded.requested_by;
  elsif p_kind = 'take' then
    if piece.score is null then raise exception 'the score comes first'; end if;
    insert into public.music_jobs (track_id, kind, requested_by)
      select p_track, 'take', auth.uid() from generate_series(1, p_count);
  elsif p_kind = 'mend' then
    select * into take from public.music_takes where id = p_take and track_id = p_track;
    if take.id is null then raise exception 'no such take'; end if;
    if take.song_id is null then raise exception 'elevenlabs kept no copy of this take'; end if;
    if p_section is null or p_section not between 0 and jsonb_array_length(take.score->'sections') - 1 then
      raise exception 'no such part';
    end if;
    insert into public.music_jobs (track_id, kind, note, take_id, section, requested_by)
      values (p_track, 'mend', note, take.id, p_section, auth.uid());
  else
    raise exception 'no such job';
  end if;
end $$;

/**
 * A sound drafted by Claude from its inspiration, from what came of its samples and from a note, with
 * two samples recorded after so the draft is heard: its name the first time, while it has only a
 * working one, its description, styles, tempo, voices and look are replaced once it is written.
 */
create function public.request_music_sound(p_sound uuid, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if not exists (select 1 from public.music_sounds where id = p_sound and inspiration <> '') then
    raise exception 'a sound is drafted from its inspiration';
  end if;
  insert into public.music_jobs (sound_id, kind, note, takes, requested_by) values (p_sound, 'sound', btrim(coalesce(p_note, '')), 2, auth.uid())
    on conflict (sound_id) where kind = 'sound' and status = 'queued'
    do update set note = left(btrim(music_jobs.note || E'\n' || excluded.note, E' \n'), 2000), requested_by = excluded.requested_by;
end $$;

/** One to four more samples of a sound as it stands. */
create function public.request_music_sample(p_sound uuid, p_count integer default 2) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if p_count is null or p_count not between 1 and 4 then raise exception 'one to four at a time'; end if;
  if not exists (select 1 from public.music_sounds where id = p_sound and cardinality(wanted) > 0) then
    raise exception 'a sound says what is heard in it first';
  end if;
  insert into public.music_jobs (sound_id, kind, requested_by)
    select p_sound, 'sample', auth.uid() from generate_series(1, p_count);
end $$;

/**
 * One of a sound's voices sung in it by the model, so it is heard before a track is made with it. Asked
 * for again while it waits or is being sung, it is asked for once.
 */
create function public.request_music_voice(p_sound uuid, p_voice text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  -- Held to the end, so that two people asking at once ask for one.
  perform 1 from public.music_sounds where id = p_sound and cardinality(wanted) > 0 for update;
  if not found then raise exception 'a sound says what is heard in it first'; end if;
  if not exists (select 1 from public.music_sounds where id = p_sound and p_voice = any (voices)) then
    raise exception 'a voice is one of its sound''s';
  end if;
  insert into public.music_jobs (sound_id, kind, note, requested_by)
    select p_sound, 'voice', p_voice, auth.uid() where not exists (select 1 from public.music_jobs
      where sound_id = p_sound and kind = 'voice' and note = p_voice and status in ('queued', 'running'));
end $$;

/** A recording of ours brought to a sound, its file already in the sound's folder, to be listened to. */
create function public.add_music_sample(p_sound uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if not exists (select 1 from public.music_sounds where id = p_sound) then raise exception 'no such sound'; end if;
  if p_path is null or p_path !~ ('^' || p_sound || '/[0-9a-f-]+\.(mp3|m4a|aac)$') then
    raise exception 'a recording is sent to its sound''s folder';
  end if;
  insert into public.music_jobs (sound_id, kind, audio_path, requested_by) values (p_sound, 'hear', p_path, auth.uid());
end $$;

/**
 * What a person says of a sample: kept, beside any others, for the sound to be heard by and its tracks
 * to follow; let go, which later drafts read; or neither.
 */
create function public.judge_music_sample(p_sample uuid, p_verdict text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sample public.music_samples;
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if p_verdict is null or p_verdict not in ('kept', 'gone', 'open') then raise exception 'a sample is kept, let go or neither'; end if;
  select * into sample from public.music_samples where id = p_sample for update;
  if sample.id is null then raise exception 'no such sample'; end if;
  if sample.voice <> '' then raise exception 'a voice is heard, not kept'; end if;
  if p_verdict = 'kept' and sample.song_id is null then raise exception 'elevenlabs kept no copy of this sample'; end if;
  update public.music_samples set kept = p_verdict = 'kept', let_go = p_verdict = 'gone' where id = sample.id;
end $$;

/** A track's waiting jobs cancelled; what is running finishes. */
create function public.cancel_music_jobs(p_track uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  update public.music_jobs set status = 'cancelled', finished_at = now() where track_id = p_track and status = 'queued';
end $$;

/** A take let go, so it is no longer shown and later scores know it was passed over, or taken back. */
create function public.let_go_music_take(p_take uuid, p_gone boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if p_gone and exists (select 1 from public.music_pieces p join public.music_tracks t on t.id = p.track_id
    where p.take_id = p_take and t.published) then
    raise exception 'the take listeners hear stays';
  end if;
  update public.music_takes set let_go = p_gone where id = p_take;
  if not found then raise exception 'no such take'; end if;
  if p_gone then update public.music_pieces set take_id = null where take_id = p_take; end if;
end $$;

/**
 * The chosen take given to its track, its file already copied to the music bucket, and the track
 * live.
 */
create function public.make_music_live(p_track uuid, p_take uuid, p_audio text, p_lyrics text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  take public.music_takes;
begin
  perform public.save_music_piece(p_track, jsonb_build_object('take_id', p_take));
  select * into take from public.music_takes where id = p_take;
  perform public.save_music_track(p_track, jsonb_build_object('audio_path', p_audio,
    'duration', greatest(1, round(take.seconds)::integer), 'lyrics', p_lyrics, 'published', true)
    || case when (select released from public.music_tracks where id = p_track) is null
      then jsonb_build_object('released', to_char(now() at time zone 'UTC', 'YYYY-MM-DD')) else '{}' end);
end $$;

-- ---------------------------------------------------------------------------------------------
-- The limits and the queue

/** The month's limit on writing, and what this month (UTC) has used or holds of everything. */
create function public.music_studio_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  month_start constant timestamptz := date_trunc('month', now(), 'UTC');
begin
  if auth.uid() is not null and not public.has_role('contributor') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return coalesce((select to_jsonb(s) - 'id' - 'updated_at' from public.music_studio s),
      '{"monthly_dollars": 20}'::jsonb)
    || (select jsonb_build_object('seconds', coalesce(sum(j.seconds), 0), 'dollars', coalesce(sum(j.cost_usd), 0),
        'covers', count(*) filter (where j.kind = 'cover' and j.status in ('running', 'done')))
      from public.music_jobs j where j.started_at >= month_start);
end $$;

/** An admin sets the limit. */
create function public.save_music_studio(p_dollars numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may set the limit' using errcode = '42501'; end if;
  insert into public.music_studio (monthly_dollars) values (p_dollars)
  on conflict (id) do update set monthly_dollars = excluded.monthly_dollars;
end $$;

/** How long a score is, in seconds; none without a score. */
create function public.music_score_seconds(s jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce(sum((x->>'seconds')::numeric), 0) from jsonb_array_elements(coalesce(s->'sections', '[]')) x
$$;

/**
 * A piece about to be made is given what its sound leaves open: the kept sample it follows, where it
 * has none still kept, and, where it may be sung, its voice. Each is the one the sound's other tracks
 * have used least, so no two in a row are made from the same. Called by claim_music_job alone, whose
 * lock keeps two pieces from being given one at once.
 */
create function public.vary_music_piece(p_track uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  piece public.music_pieces;
begin
  select * into piece from public.music_pieces where track_id = p_track for update;
  if piece.sound_id is null then return; end if;
  if not exists (select 1 from public.music_samples where id = piece.sample_id and kept) then
    piece.sample_id := (select k.id from public.music_samples k where k.sound_id = piece.sound_id and k.kept
      order by (select count(*) from public.music_pieces o where o.sample_id = k.id and o.track_id <> p_track), random() limit 1);
  end if;
  if piece.voice = '' and piece.sung is distinct from false then
    piece.voice := coalesce((select v from public.music_sounds s, unnest(s.voices) v where s.id = piece.sound_id
      order by (select count(*) from public.music_pieces o where o.sound_id = s.id and o.voice = v and o.track_id <> p_track), random() limit 1), '');
  end if;
  update public.music_pieces set sample_id = piece.sample_id, voice = piece.voice
    where track_id = p_track and (sample_id, voice) is distinct from (piece.sample_id, piece.voice);
end $$;

/**
 * The oldest job that may run, marked running with what it may use held, or none. Claude's writing
 * is held to the month's dollars; music and covers are bounded by ElevenLabs' own plan, which says so
 * itself when it is used up. One lock serves every claim, so two instances never spend the same
 * dollars, and at most `p_width` recordings are made at once, as ElevenLabs allows. A track's music is
 * made in order: nothing of it is recorded while its line is read or its score written, and no sample
 * or voice of a sound while it is drafted. A job left running is failed first and keeps its hold: the music may
 * have been made and billed. Service only.
 */
create function public.claim_music_job(p_dollars numeric, p_width integer default 2, p_stale_minutes integer default 20)
returns public.music_jobs
language plpgsql security definer set search_path = '' as $$
declare
  state jsonb;
  job public.music_jobs;
begin
  perform pg_advisory_xact_lock(hashtext('claim_music_job'));
  update public.music_jobs set status = 'failed', finished_at = now(), detail = 'Interrupted: the service stopped while it ran.'
    where status = 'running' and started_at < now() - make_interval(mins => greatest(p_stale_minutes, 1));
  state := public.music_studio_state();
  select j.* into job from public.music_jobs j
    where j.status = 'queued' and coalesce(j.track_id, j.sound_id) is not null
      and (j.kind in ('take', 'sample', 'voice', 'hear') or (state->>'dollars')::numeric + p_dollars <= (state->>'monthly_dollars')::numeric)
      and (j.kind not in ('score', 'take', 'mend') or not exists (select 1 from public.music_jobs r
        where r.track_id = j.track_id and r.status = 'running' and r.kind in ('read', 'score')))
      and (j.kind not in ('sound', 'sample', 'voice') or not exists (select 1 from public.music_jobs r
        where r.sound_id = j.sound_id and r.status = 'running' and r.kind in ('sound', 'hear')))
      and (j.kind not in ('take', 'mend', 'sample', 'voice')
        or (select count(*) from public.music_jobs r where r.status = 'running' and r.kind in ('take', 'mend', 'sample', 'voice')) < p_width)
    order by j.created_at, j.id for update of j skip locked limit 1;
  if job.id is null then return null; end if;
  update public.music_jobs set status = 'running', started_at = now(), detail = '',
      cost_usd = case when kind in ('take', 'sample', 'voice', 'hear') then 0 else p_dollars end,
      -- As long as the studio's sampleOf and voicing make them.
      seconds = case when kind = 'sample' then 30 when kind = 'voice' then 20 when kind in ('take', 'mend') then (select public.music_score_seconds(coalesce(t.score, p.score))
        from public.music_pieces p left join public.music_takes t on t.id = job.take_id where p.track_id = job.track_id) else 0 end
    where id = job.id returning * into job;
  if job.kind in ('score', 'take', 'mend') then perform public.vary_music_piece(job.track_id); end if;
  return job;
end $$;

/**
 * A job ended, with what it used and what it made (`p_made`), in one transaction. A line read fills
 * what the person left open and asks for the score and the cover; a score is put on its piece and
 * its takes asked for; a take is added, and chosen where the track is not live; a cover is added,
 * and shown the same way; a sound takes its draft and asks for its samples; a sample is added, or
 * a voice sung, and one brought by a person is kept and has the sound drafted from it. False, and
 * nothing kept but what it used, when the job was no longer running. Service only.
 */
create function public.finish_music_job(p_id uuid, p_status text, p_detail text, p_seconds numeric default 0,
  p_cost numeric default 0, p_made jsonb default null) returns boolean
language plpgsql security definer set search_path = '' as $$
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
  if coalesce(job.track_id, job.sound_id) is null then return false; end if;
  select published into live from public.music_tracks where id = job.track_id;
  case job.kind
  when 'read' then
    update public.music_tracks t set title = p_made->>'title', slug = public.music_free_slug('music_tracks', p_made->>'slug')
      from public.music_pieces p where p.track_id = t.id and t.id = job.track_id and t.title = p.titled and not t.published;
    update public.music_tracks set genre_id = coalesce(genre_id, (p_made->>'genre_id')::uuid) where id = job.track_id;
    update public.music_pieces set titled = null,
      brief = p_made->>'brief', sung = coalesce(sung, (p_made->>'sung')::boolean),
      passage_from = coalesce(passage_from, p_made->>'from'), passage_to = coalesce(passage_to, p_made->>'to')
      where track_id = job.track_id;
    insert into public.music_jobs (track_id, kind, note, takes, requested_by) values
      (job.track_id, 'score', job.note, job.takes, job.requested_by), (job.track_id, 'cover', '', 0, job.requested_by);
  when 'score' then
    -- Asked for a voice, or for none, a score settles whether the piece is sung.
    update public.music_pieces set score = p_made, sung = public.music_score_sung(p_made) where track_id = job.track_id;
    -- Words a person changed were in the score this one was written from; it brings its own.
    update public.music_tracks set lyrics = '' where id = job.track_id and not published;
    insert into public.music_jobs (track_id, kind, note, requested_by)
      select job.track_id, 'take', job.note, job.requested_by from generate_series(1, job.takes);
  when 'sound' then
    -- A working name gives way once, to a name no other sound has; one a person gave stays.
    update public.music_sounds s set
      name = case when s.description = '' and btrim(p_made->>'name') <> '' and not exists (select 1 from public.music_sounds o
        where o.id <> s.id and lower(btrim(o.name)) = lower(btrim(p_made->>'name'))) then btrim(p_made->>'name') else s.name end,
      description = p_made->>'description',
      wanted = array(select jsonb_array_elements_text(p_made->'wanted')),
      refused = array(select jsonb_array_elements_text(p_made->'refused')),
      tempo_low = (p_made->>'tempo_low')::integer, tempo_high = (p_made->>'tempo_high')::integer,
      voices = array(select jsonb_array_elements_text(p_made->'voices')), look = p_made->>'look'
    where id = job.sound_id;
    insert into public.music_jobs (sound_id, kind, note, requested_by)
      select job.sound_id, 'sample', job.note, job.requested_by from generate_series(1, job.takes);
  when 'sample', 'voice', 'hear' then
    -- What a person brings is what the sound should be, so it is kept without being asked about.
    insert into public.music_samples (id, sound_id, added, kept, voice, note, styles, plan, model, song_id, audio_path, seconds, peaks)
      values ((p_made->>'id')::uuid, job.sound_id, job.kind = 'hear', job.kind = 'hear',
        case when job.kind = 'voice' then job.note else '' end, case when job.kind = 'voice' then '' else job.note end,
        array(select jsonb_array_elements_text(p_made->'styles')), p_made->'plan', p_made->>'model', p_made->>'song_id',
        p_made->>'audio_path', (p_made->>'seconds')::numeric,
        array(select x::smallint from jsonb_array_elements_text(coalesce(p_made->'peaks', '[]')) x));
    if job.kind = 'hear' then
      insert into public.music_jobs (sound_id, kind, takes, requested_by) values (job.sound_id, 'sound', 2, job.requested_by)
        on conflict (sound_id) where kind = 'sound' and status = 'queued' do nothing;
    end if;
  when 'cover' then
    insert into public.music_covers (track_id, note, subject, model, path)
      values (job.track_id, job.note, p_made->>'subject', p_made->>'model', p_made->>'path');
    if not live then update public.music_tracks set cover_path = p_made->>'path' where id = job.track_id; end if;
  else
    insert into public.music_takes (id, track_id, from_take, section, note, plan, score, model, song_id, audio_path, seconds, peaks)
      values ((p_made->>'id')::uuid, job.track_id, job.take_id, job.section, job.note, p_made->'plan', p_made->'score',
        p_made->>'model', p_made->>'song_id', p_made->>'audio_path', (p_made->>'seconds')::numeric,
        array(select x::smallint from jsonb_array_elements_text(coalesce(p_made->'peaks', '[]')) x));
    if not live then update public.music_pieces set take_id = (p_made->>'id')::uuid,
      sung = public.music_score_sung(p_made->'score') where track_id = job.track_id; end if;
  end case;
  return true;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['music_score_ok(jsonb)', 'music_score_sung(jsonb)', 'music_score_seconds(jsonb)', 'save_music_genre_notes(uuid, jsonb)',
    'save_music_sound(uuid, jsonb)', 'remove_music_sound(uuid)',
    'start_music_track(text, text, text, uuid, uuid, text, text, boolean, integer, boolean, text, integer, uuid, text)', 'save_music_piece(uuid, jsonb)',
    'request_music_job(uuid, text, text, integer, uuid, integer)', 'request_music_sound(uuid, text)', 'request_music_sample(uuid, integer)', 'request_music_voice(uuid, text)', 'add_music_sample(uuid, text)',
    'judge_music_sample(uuid, text)', 'cancel_music_jobs(uuid)',
    'let_go_music_take(uuid, boolean)', 'make_music_live(uuid, uuid, text, text)',
    'music_studio_state()', 'save_music_studio(numeric)',
    'vary_music_piece(uuid)', 'claim_music_job(numeric, integer, integer)', 'finish_music_job(uuid, text, text, numeric, numeric, jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
    if f !~ '^(vary|claim|finish)_' then execute format('grant execute on function public.%s to authenticated', f); end if;
  end loop;
end $$;

-- The takes, private until one becomes a track and its file is copied to the music bucket, and the
-- samples sounds are trained on, which stay private.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('music-takes', 'music-takes', false, 52428800, array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac'])
    on conflict (id) do nothing;
  drop policy if exists "Contributors hear the takes" on storage.objects;
  drop policy if exists "Contributors remove takes" on storage.objects;
  drop policy if exists "Contributors bring a sound recordings" on storage.objects;
  create policy "Contributors bring a sound recordings" on storage.objects for insert to authenticated
    with check (bucket_id = 'music-takes' and (select public.can_contribute('music')));
  create policy "Contributors hear the takes" on storage.objects for select to authenticated
    using (bucket_id = 'music-takes' and (select public.has_role('contributor')));
  create policy "Contributors remove takes" on storage.objects for delete to authenticated
    using (bucket_id = 'music-takes' and (select public.can_contribute('music')));
end $$;
