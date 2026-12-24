import { Grid, MediaTile } from "@ws/ui";
import { AlbumPicture } from "../../components/studio/album-picture";
import { AiMark } from "../../components/studio/studio-marks";
import { StudioPicture } from "../../components/studio/studio-picture";
import {
  albumHref,
  countOf,
  fileHref,
  type Shelf,
  type StudioAlbum,
  type StudioFile,
  typeOf,
} from "../../lib/studio";
import { StudioSounds } from "./studio-sounds";

/** Files as their shelf shows them: sound as rows that play, clips wide, everything else square. */
export function StudioFiles({ files, shelf }: { files: StudioFile[]; shelf: Shelf | null }) {
  if (!files.length) return null;
  if (shelf === "music" || shelf === "sound") return <StudioSounds files={files} />;
  const wide = shelf === "footage";
  return (
    <Grid base={wide ? 1 : 2} cols={3} lg={wide ? 3 : 4} spacing="md">
      {files.map((file) => (
        <MediaTile
          key={file.id}
          href={fileHref(file.id)}
          artwork={<StudioPicture file={file} shape={wide ? "wide" : "square"} />}
          title={file.title}
          subtitle={typeOf(file)}
        />
      ))}
    </Grid>
  );
}

/** Collections, each a tile of its first files with whom it is by and how much it holds. */
export function StudioCollections({ albums }: { albums: StudioAlbum[] }) {
  return (
    <Grid base={2} cols={3} lg={4} spacing="md">
      {albums.map((album) => (
        <MediaTile
          key={album.id}
          href={albumHref(album.id)}
          artwork={<AlbumPicture album={album} />}
          title={
            album.ai_label ? (
              <span className="flex min-w-0 items-center gap-xs">
                <span className="truncate">{album.title}</span>
                <AiMark />
              </span>
            ) : (
              album.title
            )
          }
          subtitle={[album.credit, countOf(album.firsts, album.pieces)].filter(Boolean).join(", ")}
        />
      ))}
    </Grid>
  );
}
