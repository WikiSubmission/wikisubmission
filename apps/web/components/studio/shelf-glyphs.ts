import {
  ArchiveGlyph,
  DocumentGlyph,
  EditGlyph,
  MusicGlyph,
  PeopleGlyph,
  PhotoGlyph,
  VideoGlyph,
  VolumeGlyph,
} from "@ws/ui";
import type { Shelf } from "../../lib/studio";

/** A glyph for each shelf, on the public cards and where the team adds files. */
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

/** What stands scattered about the name: a glyph for each medium. */
export const STUDIO_GLYPHS = ["music", "footage", "photo", "sound", "graphic", "template"] as const;
