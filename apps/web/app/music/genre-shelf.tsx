import { Artwork, Row, Shelf } from "@ws/ui";
import { genreHref } from "../../lib/music";

/** A genre as Music's page offers it: its name and how many tracks it holds. */
export interface GenreCount {
  id: string;
  slug: string;
  name: string;
  tracks: number;
}

/**
 * Genres as the tracks above them are set: compact rows, four to a column, each a small tile on
 * the tone its id picks, its name and how many tracks it holds, the way to its page.
 */
export function GenreShelf({ genres }: { genres: ReadonlyArray<GenreCount> }) {
  return (
    <Shelf label="Genres" size="large" rows={4} flow="column">
      {genres.map((g) => (
        <Row
          key={g.id}
          href={genreHref(g.slug)}
          className="rounded-control px-xs"
          artwork={<Artwork src={null} seed={g.id} size="fill" className="h-full rounded-none" />}
          title={g.name}
          meta={g.tracks === 1 ? "1 track" : `${g.tracks} tracks`}
        />
      ))}
    </Shelf>
  );
}
