import { Grid, MediaTile, Shelf as Row, VStack } from "@ws/ui";
import { AlbumPicture } from "../../components/studio/album-picture";
import { AiMark, LanguagePill } from "../../components/studio/studio-marks";
import { StudioPicture } from "../../components/studio/studio-picture";
import { StudioTally } from "../../components/studio/studio-tally";
import {
  albumHref,
  fileHref,
  lineOf,
  type Shelf,
  type StudioAlbum,
  type StudioFile,
  typeOf,
} from "../../lib/studio";
import { StudioSounds } from "./studio-sounds";

/** Files as their shelf shows them: sound as rows, clips wide, everything else square. */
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
    href={fileHref(file)}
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
        <CollectionTile key={album.id} album={album} />
      ))}
    </Grid>
  );
}

const CollectionTile = ({ album }: { album: StudioAlbum }) => (
  <MediaTile
    href={albumHref(album)}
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
    subtitle={<StudioTally files={album.firsts} count={album.pieces} by={album.credit} />}
  />
);

/**
 * The first of a shelf: its collections, then its files. Both are square tiles in one grid, so one
 * of each stands side by side. Clips are wide and sounds are rows, so there the files follow beneath.
 */
export function StudioFirst({
  shelf,
  collections,
  files,
  most,
}: {
  shelf: Shelf;
  collections: StudioAlbum[];
  files: StudioFile[];
  /** How many files were asked for: that many means there are more, and the last row ends whole. */
  most: number;
}) {
  if (shelf === "footage" || shelf === "music" || shelf === "sound")
    return (
      <VStack spacing="md">
        {collections.length ? <StudioCollections albums={collections} /> : null}
        <StudioFiles files={files} shelf={shelf} />
      </VStack>
    );
  const shown = files.length < most ? files : files.slice(0, most - (collections.length % ACROSS));
  return (
    <Grid base={2} cols={3} lg={ACROSS} spacing="md">
      {collections.map((album) => (
        <CollectionTile key={album.id} album={album} />
      ))}
      {shown.map((file) => (
        <FileTile key={file.id} file={file} shape="square" />
      ))}
    </Grid>
  );
}

/** Square tiles in a row at a page's full width. */
const ACROSS = 4;
