import type { Chapter } from "@ws/quran";

const rules = new Intl.PluralRules("en-US", { type: "ordinal" });
const SUFFIX: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };
const ordinal = (n: number) => `${n}${SUFFIX[rules.select(n)] ?? "th"}`;

/**
 * A sura's facts as Apple TV lists a title's: "Sura 2 · 286 verses · Revealed 87th" at the head of
 * its page, or without its place (`place: false`) where the place is said above them, as on its
 * card.
 */
export const suraFacts = (
  chapter: Pick<Chapter, "number" | "verses" | "revelationOrder">,
  { place = true }: { place?: boolean } = {},
) =>
  [
    place ? `Sura ${chapter.number}` : null,
    `${chapter.verses} verses`,
    chapter.revelationOrder ? `Revealed ${ordinal(chapter.revelationOrder)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
