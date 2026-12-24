import {
  ArchiveGlyph,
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
import { RECENT, recentHref, type Shelf, shelfHref, shelves } from "../../../lib/studio";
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
  archives: ArchiveGlyph,
} as const satisfies Record<Shelf, unknown>;

/** A color for each. There are six, so the last two take the first two's, apart from them. */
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
 * The newest and each shelf as compact cards, a glyph and a name on a plain color: three across on a
 * phone, and all in one row where there is room. The newest is there once there are shelves to be
 * newest of.
 */
export function StudioKinds({ shelves: held }: { shelves: Shelf[] }) {
  const kinds = [
    ...(held.length > 1
      ? [
          {
            key: "recent",
            name: RECENT,
            href: recentHref(),
            Glyph: HistoryGlyph,
            tone: "sage" as const,
          },
        ]
      : []),
    ...held.map((shelf) => ({
      key: shelf,
      name: shelves[shelf],
      href: shelfHref(shelf),
      Glyph: GLYPHS[shelf],
      tone: TONES[shelf],
    })),
  ];
  return (
    <nav aria-label="Studio by kind" className="studio-kinds">
      {kinds.map(({ key, name, href, Glyph, tone }) => (
        <TileLink
          key={key}
          href={href}
          seed={key}
          tone={tone}
          intensity="fill"
          plain
          className="flex-col gap-xs p-sm"
        >
          <Glyph className="size-icon-lg" aria-hidden />
          <Text as="span" font="label">
            {name}
          </Text>
        </TileLink>
      ))}
    </nav>
  );
}
