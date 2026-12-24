import { Grid, MediaTile } from "@ws/ui";
import { AlbumPicture } from "../../components/studio/album-picture";
import { StudioPicture } from "../../components/studio/studio-picture";
import {
  albumHref,
  countOf,
  fileHref,
  type Shelf,
  type StudioItem,
  typeOf,
} from "../../lib/studio";
import { StudioSounds } from "./studio-sounds";

/**
 * Files as their shelf shows them: sound as rows that play, clips wide, everything else square.
 * An album is one tile, whatever its shelf.
 */
export function StudioFiles({ items, shelf }: { items: StudioItem[]; shelf: Shelf | null }) {
  const heard = shelf === "music" || shelf === "sound";
  const wide = shelf === "footage";
  const tiles = heard ? items.filter((i) => i.album) : items;
  const rows = heard ? items.filter((i) => !i.album) : [];
  return (
    <>
      {tiles.length ? (
        <Grid base={wide ? 1 : 2} cols={3} lg={wide ? 3 : 4} spacing="md">
          {tiles.map(({ file, album }) =>
            album ? (
              <MediaTile
                key={album.id}
                href={albumHref(album.id)}
                artwork={<AlbumPicture album={album} shape={wide ? "wide" : "square"} />}
                title={album.title}
                subtitle={`Album, ${countOf(album.firsts, album.pieces)}`}
              />
            ) : (
              <MediaTile
                key={file.id}
                href={fileHref(file.id)}
                artwork={<StudioPicture file={file} shape={wide ? "wide" : "square"} />}
                title={file.title}
                subtitle={typeOf(file)}
              />
            ),
          )}
        </Grid>
      ) : null}
      {rows.length ? <StudioSounds files={rows.map((i) => i.file)} /> : null}
    </>
  );
}
