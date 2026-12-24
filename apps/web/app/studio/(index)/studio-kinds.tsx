import {
  DocumentGlyph,
  EditGlyph,
  type GeometryTone,
  HistoryGlyph,
  MusicGlyph,
  PeopleGlyph,
  PhotoGlyph,
  Text,
  TileLink,
  VideoGlyph,
  VolumeGlyph,
} from "@ws/ui";
import { type Shelf, shelfHref, shelves } from "../../../lib/studio";
import "./studio-kinds.css";

/** A glyph for each shelf: scattered about Studio's name, then on the card that opens it. */
export const GLYPHS = {
  music: MusicGlyph,
  footage: VideoGlyph,
  photo: PhotoGlyph,
  sound: VolumeGlyph,
  graphic: EditGlyph,
  template: DocumentGlyph,
  community: PeopleGlyph,
  archives: HistoryGlyph,
} as const satisfies Record<Shelf, unknown>;

/** A color for each. There are six, so the last two take the first two's, a row away from them. */
const TONES = {
  footage: "indigo",
  photo: "teal",
  graphic: "amber",
  music: "plum",
  sound: "sage",
  template: "rose",
  community: "indigo",
  archives: "teal",
} as const satisfies Record<Shelf, GeometryTone>;

/**
 * The shelves as large cards, each its glyph and its name on a plain color. They widen to fill whatever row they fall in, so no number of them leaves a gap.
 */
export function StudioKinds({ shelves: held }: { shelves: Shelf[] }) {
  return (
    <nav aria-label="Studio by kind" className="studio-kinds">
      {held.map((shelf) => {
        const Glyph = GLYPHS[shelf];
        return (
          <TileLink
            key={shelf}
            href={shelfHref(shelf)}
            seed={shelf}
            tone={TONES[shelf]}
            intensity="fill"
            plain
            className="flex-col justify-between"
          >
            <Glyph className="size-xl" aria-hidden />
            <Text as="span" font="heading">
              {shelves[shelf]}
            </Text>
          </TileLink>
        );
      })}
    </nav>
  );
}
