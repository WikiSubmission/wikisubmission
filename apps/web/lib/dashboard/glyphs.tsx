import {
  AlertGlyph,
  BellGlyph,
  BookGlyph,
  EditGlyph,
  GearGlyph,
  GiftGlyph,
  GlobeGlyph,
  GridGlyph,
  InfoGlyph,
  LanguageGlyph,
  MailGlyph,
  MusicGlyph,
  PeopleGlyph,
  PersonGlyph,
  PhotoGlyph,
  SparkleGlyph,
  TableGlyph,
  UsageGlyph,
} from "@ws/ui";
import type { ComponentType } from "react";
import type { TabGlyph } from "./tools";

/** Each section's glyph by its registry name, for the sidebar and the phone picker. */
export const GLYPH: Record<TabGlyph, ComponentType<{ "aria-hidden"?: boolean }>> = {
  person: PersonGlyph,
  people: PeopleGlyph,
  usage: UsageGlyph,
  globe: GlobeGlyph,
  sparkle: SparkleGlyph,
  book: BookGlyph,
  bell: BellGlyph,
  mail: MailGlyph,
  alert: AlertGlyph,
  gift: GiftGlyph,
  gear: GearGlyph,
  language: LanguageGlyph,
  music: MusicGlyph,
  photo: PhotoGlyph,
  table: TableGlyph,
  info: InfoGlyph,
  edit: EditGlyph,
};

/** The Overview's glyph: the whole dashboard, laid out. */
export const OverviewGlyph = GridGlyph;
