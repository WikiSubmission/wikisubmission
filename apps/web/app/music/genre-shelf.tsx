import { ButtonLink, Rail } from "@ws/ui";
import { genreHref } from "../../lib/music";

/** A genre as Music's page offers it. */
export interface GenreName {
  id: string;
  slug: string;
  name: string;
}

/** Genres as one row of glass, each the way to its page, so the tracks beneath are never far down. */
export function GenreShelf({ genres }: { genres: ReadonlyArray<GenreName> }) {
  return (
    <Rail className="gap-sm">
      {genres.map((g) => (
        <ButtonLink key={g.id} variant="glass" href={genreHref(g.slug)} className="shrink-0">
          {g.name}
        </ButtonLink>
      ))}
    </Rail>
  );
}
