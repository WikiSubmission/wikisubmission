-- Artists and genres in an order the contributors set, as the Library's shelves are: the music
-- bar takes the genres in it, the artist rows the artists. Rows already here keep position 0 and
-- fall back to their names, so the order begins as it was; one added later goes last.

alter table public.music_artists add column position integer not null default 0 check (position >= 0);
alter table public.music_genres add column position integer not null default 0 check (position >= 0);

-- A new artist or genre takes the place after the last.
create or replace function public.music_place_last() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  execute format('select coalesce(max(position) + 1, 0) from public.%I', tg_table_name) into new.position;
  return new;
end $$;

revoke all on function public.music_place_last() from public, anon, authenticated;

create trigger music_artists_place_last before insert on public.music_artists
  for each row execute function public.music_place_last();
create trigger music_genres_place_last before insert on public.music_genres
  for each row execute function public.music_place_last();

-- The whole order of artists or of genres, each named once, the first at position 0.
create or replace function public.reorder_music(p_kind text, p_ids uuid[]) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  t text;
  total integer;
  i integer;
  moved integer;
begin
  if not public.has_role('contributor') then
    raise exception 'only a contributor may arrange the music' using errcode = 'insufficient_privilege';
  end if;
  t := case p_kind when 'artists' then 'music_artists' when 'genres' then 'music_genres' end;
  if t is null then raise exception 'an order is of artists or of genres'; end if;
  execute format('select count(*) from public.%I', t) into total;
  if coalesce(array_length(p_ids, 1), 0) <> total
    or (select count(distinct x) from unnest(p_ids) x) <> total then
    raise exception 'an order names every one of them, once';
  end if;
  for i in 1 .. total loop
    execute format('update public.%I set position = $1, updated_at = now() where id = $2', t)
      using i - 1, p_ids[i];
    get diagnostics moved = row_count;
    if moved <> 1 then raise exception 'an order names one that is not here'; end if;
  end loop;
end $$;

revoke all on function public.reorder_music(text, uuid[]) from public, anon;
grant execute on function public.reorder_music(text, uuid[]) to authenticated;
