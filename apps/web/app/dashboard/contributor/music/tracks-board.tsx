import "server-only";

import { creditLine, needsNote } from "../../../../lib/music";
import { newTrackHref, trackSheet } from "./links";
import { genreLines, trackLines } from "./reads";
import { TracksTable } from "./tracks-table";

/**
 * Every track, the latest added first, made ready for its table (`TracksTable`), which finds,
 * narrows and ranks them in place: who each is by, its genre, when it came out, its length, and
 * what it still lacks before listeners may hear it (its recording, why it may be shared, the
 * credit or license that reason asks for), as its sheet's switch requires. One is added from
 * Add track at the page's head, in steps (`new/track-composer.tsx`).
 */
export async function TracksBoard() {
  const [list, genres] = await Promise.all([trackLines(), genreLines()]);
  const genre = new Map(genres.map((g) => [g.id, g.name]));
  return (
    <TracksTable
      addHref={newTrackHref}
      tracks={list.map((s) => ({
        id: s.id,
        href: trackSheet(s.id),
        title: s.title,
        credit: creditLine(s.artists),
        genre: (s.genre_id && genre.get(s.genre_id)) || "",
        released: s.released,
        seconds: s.audio_path ? s.duration : null,
        published: s.published,
        featured: s.featured,
        needs: [
          s.audio_path ? "" : "Recording",
          s.rights ? "" : "Rights",
          s.rights && needsNote(s.rights) && !s.rights_note ? "Credit or license" : "",
        ].filter(Boolean),
      }))}
    />
  );
}
