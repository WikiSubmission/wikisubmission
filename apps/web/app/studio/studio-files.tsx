import { Grid, MediaTile, Shelf as Row, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { AlbumPicture } from "../../components/studio/album-picture";
import { natureMark } from "../../components/studio/nature-mark";
import { LanguagePill, unsaidLanguage } from "../../components/studio/studio-marks";
import { StudioPicture } from "../../components/studio/studio-picture";
import { StudioTally } from "../../components/studio/studio-tally";
import {
  albumHref,
  fileHref,
  lineOf,
  mixes,
  recitedParts,
  type Shelf,
  type StudioAlbum,
  type StudioFile,
  type StudioThing,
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
  if (shelf === "music" || shelf === "sound") return <StudioSounds files={files} own={own} />;
  const wide = shelf === "footage";
  return (
    <Grid base={wide ? 1 : 2} cols={3} lg={wide ? 3 : 4} spacing="md">
      {files.map((file) => (
        <FileTile
          key={file.id}
          file={file}
          shape={wide ? "wide" : "square"}
          own={own}
          marked={!own || mixes(shelf)}
        />
      ))}
    </Grid>
  );
}

const FileTile = ({
  file,
  shape,
  own = false,
  marked,
}: {
  file: StudioFile;
  shape: "wide" | "square";
  own?: boolean;
  /** It says which kind it is, but for among its own collection's files of one kind. */
  marked: boolean;
}) => (
  <MediaTile
    href={fileHref(file)}
    artwork={<StudioPicture file={file} shape={shape} marked={marked} />}
    mark={marked ? natureMark([file]) : null}
    title={file.title}
    subtitle={own ? typeOf(file) : lineOf(file)}
  />
);

const ThingTile = ({ thing: { file, album } }: { thing: StudioThing }) =>
  file ? <FileTile file={file} shape="square" marked /> : <CollectionTile album={album} />;
const idOf = ({ file, album }: StudioThing) => file?.id ?? album?.id;

/** Files of every kind, and the collections seen as one, square in one grid. */
export function StudioThings({ things }: { things: StudioThing[] }) {
  return (
    <Grid base={2} cols={3} lg={ACROSS} spacing="md">
      {things.map((thing) => (
        <ThingTile key={idOf(thing)} thing={thing} />
      ))}
    </Grid>
  );
}

/** The same in one row that scrolls sideways. */
export function StudioRow({
  label,
  things,
  more,
}: {
  label: string;
  things: StudioThing[];
  /** The last tile, which goes on to the rest. */
  more?: ReactNode;
}) {
  return (
    <Row label={label}>
      {things.map((thing) => (
        <ThingTile key={idOf(thing)} thing={thing} />
      ))}
      {more}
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

/** A recitation's says its language, and whose voice it is in the place of whom to credit. */
function CollectionTile({ album }: { album: StudioAlbum }) {
  const recited = recitedParts(album.title);
  const title = recited?.title ?? album.title;
  const language = unsaidLanguage(title, album.language);
  return (
    <MediaTile
      href={albumHref(album)}
      artwork={<AlbumPicture album={album} marked />}
      mark={natureMark(album.firsts)}
      title={
        language ? (
          <span className="flex min-w-0 items-center gap-xs">
            <span className="truncate">{title}</span>
            <LanguagePill language={language} />
          </span>
        ) : (
          title
        )
      }
      subtitle={
        <StudioTally
          files={album.firsts}
          count={album.pieces}
          by={recited?.reciter ?? album.credit}
          ai={album.ai_label}
        />
      }
    />
  );
}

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
        <FileTile key={file.id} file={file} shape="square" marked />
      ))}
    </Grid>
  );
}

/** Square tiles in a row at a page's full width. */
const ACROSS = 4;
