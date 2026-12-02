import { Artwork, MediaTile, Shelf } from "@ws/ui";
import { genreHref } from "../../lib/music";

/** A genre as Music's page offers it: its name and how many tracks it holds. */
export interface GenreCount {
  id: string;
  slug: string;
  name: string;
  tracks: number;
}

/**
 * Genres as a row of tiles, each on the tone its id picks, each the way to its page, at the
 * featured row's size, so the two change places without the page moving.
 */
export function GenreShelf({ genres }: { genres: ReadonlyArray<GenreCount> }) {
  return (
    <Shelf label="Genres" size="large">
      {genres.map((g) => (
        <MediaTile
          key={g.id}
          href={genreHref(g.slug)}
          artwork={<Artwork src={null} seed={g.id} size="fill" />}
          title={g.name}
          subtitle={g.tracks === 1 ? "1 track" : `${g.tracks} tracks`}
        />
      ))}
    </Shelf>
  );
}
