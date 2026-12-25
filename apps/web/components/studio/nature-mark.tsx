import { DocumentGlyph, MusicGlyph, PhotoGlyph, PlayGlyph, VolumeGlyph } from "@ws/ui";
import { type Nature, naturesOf, type StudioFile } from "../../lib/studio";

const NATURES = {
  video: [PlayGlyph, "Video"],
  picture: [PhotoGlyph, "Picture"],
  music: [MusicGlyph, "Music"],
  sound: [VolumeGlyph, "Sound"],
  document: [DocumentGlyph, "Document"],
} as const satisfies Record<Nature, unknown>;

/** What a file is, or each kind a collection holds, as glyphs on its tile (`MediaTile`'s `mark`). */
export const natureMark = (files: readonly Pick<StudioFile, "mime" | "medium">[]) => {
  const held = naturesOf(files);
  if (!held.length) return null;
  return held.map((nature) => {
    const [Glyph, name] = NATURES[nature];
    return (
      <span key={nature} className="inline-flex">
        <Glyph aria-hidden className="size-icon-sm" />
        <span className="sr-only">{name}</span>
      </span>
    );
  });
};
