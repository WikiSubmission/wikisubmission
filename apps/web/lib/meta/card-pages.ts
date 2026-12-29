import { site, siteGroups } from "@ws/site";
import { ASSISTANT } from "../../content/assistant.ts";
import { DOCUMENTS } from "../../content/quran.ts";

/*
 * The cards of the site's own pages: the page's name, a line from the site map where it has one,
 * and over the name the area it belongs to, where the name does not already say it. A closed
 * table, so the card route draws only these, never text from an address. The home page has the
 * site's own card.
 */

/** An area's name, as a page's card names it over the page's own. */
export const CARD_AREAS = {
  quran: "Quran",
  scripture: "Scripture",
  practices: "Practices",
  music: "Music",
  studio: "Studio",
  library: "Library",
  communities: "Communities",
  nonprofit: "Nonprofit",
  ai: ASSISTANT,
} as const;

export type CardArea = keyof typeof CARD_AREAS;

/** What the site map says of a link, for a page's line. */
const described = (href: string) =>
  siteGroups.flatMap((g) => g.links).find((l) => l.href === href)?.description;
const group = (id: string) => siteGroups.find((g) => g.id === id);

interface CardPageEntry {
  title: string;
  line?: string | undefined;
  area: CardArea;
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
  },
  music: { title: "Music", line: described(site.music), area: "music" },
  studio: { title: "Studio", line: described(site.studio), area: "studio" },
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
  brand: { title: "Brand", line: described(site.brand), area: "nonprofit" },
  donate: { title: "Donate", area: "nonprofit" },
  chat: { title: ASSISTANT, area: "ai" },
} as const satisfies Record<string, CardPageEntry>;

export type CardPage = keyof typeof CARD_PAGES;

export const isCardPage = (p: string | null): p is CardPage =>
  p !== null && Object.hasOwn(CARD_PAGES, p);
