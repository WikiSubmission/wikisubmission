import { site, siteGroups } from "@ws/site";
import type { GeometryTone } from "@ws/ui";
import { ASSISTANT } from "../../content/assistant.ts";
import { DOCUMENTS } from "../../content/quran.ts";
import type { TILE_GLYPHS } from "./card.tsx";

/*
 * The cards of the site's own pages, drawn as a track's is: the page's name on the leading side,
 * a line from the site map where it has one, and on the trailing side its area's tile, the
 * area's tone and pattern with its glyph and name. A closed table, so the card route draws only
 * these, never text from an address. The home page keeps the mark alone.
 */

type Glyph = keyof typeof TILE_GLYPHS;

/** An area's tile: its name, its glyph, its tone. Its pattern comes from its id (`geometryFor`). */
export const CARD_AREAS = {
  quran: { label: "Quran", glyph: "book", tone: "indigo" },
  scripture: { label: "Scripture", glyph: "book", tone: "indigo" },
  practices: { label: "Practices", glyph: "sun", tone: "amber" },
  music: { label: "Music", glyph: "music", tone: "rose" },
  media: { label: "Media", glyph: "recording", tone: "rose" },
  library: { label: "Library", glyph: "library", tone: "teal" },
  communities: { label: "Communities", glyph: "people", tone: "sage" },
  nonprofit: { label: "Nonprofit", glyph: "globe", tone: "plum" },
  ai: { label: ASSISTANT, glyph: "sparkle", tone: "plum" },
} as const satisfies Record<string, { label: string; glyph: Glyph; tone: GeometryTone }>;

export type CardArea = keyof typeof CARD_AREAS;

/** What the site map says of a link, for a page's line. */
const described = (href: string) =>
  siteGroups.flatMap((g) => g.links).find((l) => l.href === href)?.description;
const group = (id: string) => siteGroups.find((g) => g.id === id);

interface CardPageEntry {
  title: string;
  line?: string | undefined;
  area: CardArea;
  /** In place of the area's glyph: fasting's moon among the Practices' sun. */
  glyph?: Glyph;
}

export const CARD_PAGES = {
  quran: { title: "Quran", line: described("/quran"), area: "quran" },
  suras: { title: "Suras", area: "quran" },
  appendices: { title: DOCUMENTS.appendices, area: "quran" },
  topics: { title: "Topics", area: "quran" },
  scripture: { title: "Scripture", line: group("scripture")?.description, area: "scripture" },
  "prayer-times": {
    title: "Prayer times",
    line: described(`${site.practices}/prayer-times`),
    area: "practices",
  },
  fasting: {
    title: "Fasting",
    line: described(`${site.practices}/fasting`),
    area: "practices",
    glyph: "moon",
  },
  music: { title: "Music", line: described(site.music), area: "music" },
  media: { title: "Media", line: group("media")?.description, area: "media" },
  library: { title: "The Library", line: described(site.library), area: "library" },
  communities: { title: "Communities", line: described("/communities"), area: "communities" },
  "communities-online": {
    title: "Communities online",
    line: described("/communities/online"),
    area: "communities",
  },
  nonprofit: { title: "Nonprofit", line: group("legal")?.description, area: "nonprofit" },
  transparency: { title: "Transparency", line: described(site.transparency), area: "nonprofit" },
  bylaws: { title: "Bylaws", line: described(site.bylaws), area: "nonprofit" },
  contact: { title: "Contact", line: described(site.contactPage), area: "nonprofit" },
  privacy: { title: "Privacy policy", line: described(site.privacy), area: "nonprofit" },
  terms: { title: "Terms of service", line: described(site.terms), area: "nonprofit" },
  rights: { title: "Rights and credits", line: described(site.rights), area: "nonprofit" },
  listings: { title: "Listing standard", line: described(site.listings), area: "nonprofit" },
  donate: { title: "Donate", area: "nonprofit", glyph: "gift" },
  chat: { title: ASSISTANT, area: "ai" },
} as const satisfies Record<string, CardPageEntry>;

export type CardPage = keyof typeof CARD_PAGES;

export const isCardPage = (p: string | null): p is CardPage =>
  p !== null && Object.hasOwn(CARD_PAGES, p);
