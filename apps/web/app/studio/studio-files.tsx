import { Grid, MediaTile, Shelf as Row } from "@ws/ui";
import { AlbumPicture } from "../../components/studio/album-picture";
import { AiMark, LanguagePill } from "../../components/studio/studio-marks";
import { StudioPicture } from "../../components/studio/studio-picture";
import {
  albumHref,
  countOf,
  fileHref,
  lineOf,
  type Shelf,
  type StudioAlbum,
  type StudioFile,
  typeOf,
} from "../../lib/studio";
import { StudioSounds } from "./studio-sounds";

/** Files as their shelf shows them: sound as rows that play, clips wide, everything else square. */
export function StudioFiles({
  files,
  shelf,
  own = false,
}: {
  files: StudioFile[];
  shelf: Shelf | null;
  /** Whether they are on their own collection's page, whose name they need not say. */
  own?: boolean;
}) {
  if (!files.length) return null;
  if (shelf === "music" || shelf === "sound") return <StudioSounds files={files} />;
  const wide = shelf === "footage";
  return (
    <Grid base={wide ? 1 : 2} cols={3} lg={wide ? 3 : 4} spacing="md">
      {files.map((file) => (
        <FileTile key={file.id} file={file} shape={wide ? "wide" : "square"} own={own} />
      ))}
    </Grid>
  );
}

const FileTile = ({
  file,
  shape,
  own = false,
}: {
  file: StudioFile;
  shape: "wide" | "square";
  own?: boolean;
}) => (
  <MediaTile
    href={fileHref(file.id)}
    artwork={<StudioPicture file={file} shape={shape} />}
    title={file.title}
    subtitle={own ? typeOf(file) : lineOf(file)}
  />
);

/** Files of every kind in one row that scrolls sideways. */
export function StudioRow({ label, files }: { label: string; files: StudioFile[] }) {
  return (
    <Row label={label}>
      {files.map((file) => (
        <FileTile key={file.id} file={file} shape="square" />
      ))}
    </Row>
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
            album.ai_label || album.language ? (
              <span className="flex min-w-0 items-center gap-xs">
                <span className="truncate">{album.title}</span>
                <LanguagePill language={album.language} />
                {album.ai_label ? <AiMark /> : null}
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
