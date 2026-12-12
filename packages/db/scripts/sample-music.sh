#!/bin/sh
# Optional, so an empty catalog can still be checked without removing any tracks.
. "$(dirname "$0")/lib.sh"
require_stack
[ "$db_container" = "$stack_container" ] && [ -z "${LOCAL_DB_HOST:-}" ] && [ -z "${LOCAL_DB_NAME:-}" ] || exit 1
case "${1:-13}" in 1|13) count=${1:-13} ;; *) echo "Choose 1 or 13 tracks"; exit 1 ;; esac
[ "$(local_psql -Atc "select exists(select from public.library_works where slug='sample-recording') and not exists(select from public.music_tracks where slug not like 'sample-tone-%')")" = t ] || {
  echo "Only a local sample library without other tracks can take these samples."
  exit 1
}
status=$(pnpm exec supabase status -o env)
url=$(printf '%s\n' "$status" | sed -n 's/^API_URL="\(.*\)"$/\1/p')
key=$(printf '%s\n' "$status" | sed -n 's/^SERVICE_ROLE_KEY="\(.*\)"$/\1/p')
case "$url" in http://127.0.0.1:*|http://localhost:*) ;; *) exit 1 ;; esac
file=$(mktemp)
trap 'rm -f "$file"' EXIT
for i in $(seq 1 "$count"); do
  id=$(printf '0192a3b4-c5d6-7e8f-9a0b-00000000%04d' "$i")
  audio="tracks/$id/tone.mp3"
  if [ "$(local_psql -Atc "select exists(select from public.music_tracks where id='$id' and slug='sample-tone-$i')")" = t ]; then continue; fi
  ffmpeg -v error -y -f lavfi -i "sine=frequency=$((200 + 20*i)):duration=5" -af 'volume=0.2' -f mp3 "$file"
  curl -fsS -H "Authorization: Bearer $key" -H "apikey: $key" -H "content-type: audio/mpeg" \
    --data-binary "@$file" "$url/storage/v1/object/music/$audio" >/dev/null
  local_psql -1 <<SQL
insert into public.music_artists (slug, name) values ('sample-tones', 'Sample tones') on conflict (slug) do nothing;
insert into public.music_tracks (id, slug, title, audio_path, duration, rights, published, released)
values ('$id','sample-tone-$i',case when $i=2 then 'A long sample title to check how the last words fit on a narrow screen' else 'Sample tone $i' end,
  '$audio', 5, 'original', true, date '2026-01-01' + $i);
insert into public.music_track_artists (track_id, artist_id, position)
select '$id', id, 0 from public.music_artists where slug='sample-tones';
SQL
done
