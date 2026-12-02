import {
  BellGlyph,
  BookGlyph,
  EditGlyph,
  GearGlyph,
  GlobeGlyph,
  GridGlyph,
  InfoGlyph,
  LanguageGlyph,
  MusicGlyph,
  PeopleGlyph,
  PersonGlyph,
  PhotoGlyph,
  SparkleGlyph,
  TableGlyph,
} from "@ws/ui";
import type { ComponentType } from "react";
import type { TabGlyph } from "./tools";

/** Each section's glyph by its registry name, for the sidebar and the phone picker. */
export const GLYPH: Record<TabGlyph, ComponentType<{ "aria-hidden"?: boolean }>> = {
  person: PersonGlyph,
  people: PeopleGlyph,
  globe: GlobeGlyph,
  sparkle: SparkleGlyph,
  book: BookGlyph,
  bell: BellGlyph,
  gear: GearGlyph,
  language: LanguageGlyph,
  music: MusicGlyph,
  table: TableGlyph,
  photo: PhotoGlyph,
  info: InfoGlyph,
  edit: EditGlyph,
};

/** The Overview's glyph: the whole dashboard, laid out. */
export const OverviewGlyph = GridGlyph;
