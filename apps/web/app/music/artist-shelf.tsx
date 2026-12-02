import { PersonTile, Shelf } from "@ws/ui";
import { artistHref } from "../../lib/music";

/** Artists as a row of their pictures, each the way to their page. */
export function ArtistShelf({
  artists,
  label = "Artists",
}: {
  artists: ReadonlyArray<{ slug: string; name: string; picture: string | null }>;
  label?: string;
}) {
  return (
    <Shelf label={label} size="fit">
      {artists.map((a) => (
        <PersonTile key={a.slug} name={a.name} avatar={a.picture} href={artistHref(a.slug)} even />
      ))}
    </Shelf>
  );
}
