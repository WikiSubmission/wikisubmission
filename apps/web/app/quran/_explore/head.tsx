import type { Suggestion } from "@ws/quran";
import { Shelf } from "@ws/ui";
import { DOCUMENTS } from "../../../content/quran";
import { dayVerseCard } from "../../../lib/quran";
import type { ChapterSummary } from "../../../lib/reader/href";
import { ContinueTile } from "./continue-tile";
import { DailyCard } from "./daily-card";
import { DayVerse } from "./day-verse";

/**
 * The head of the Quran's front, as the app's `QuranHead` opens it and Apple Books opens on
 * Reading Now: a row that swipes, each card most of the width so the next shows at the edge, one
 * height. First the Daily reading, its cover, title and passage, opening its page (`DailyCard`);
 * then the day's verse, whole, under the day's theme (`DayVerse`); then where the reader is, the
 * latest of the Quran in their history (`ContinueTile`). A day with no verse chosen, or whose
 * verse cannot be read, shows no verse card. `day` is the day the suggestions were read for.
 * Home and the Quran front share the same minimum `day-row`
 * height (day-cover.css), so a short verse or a day with no card never leaves it low.
 */
export async function QuranHead({
  day,
  suggestions,
  chapters,
  appendices,
}: {
  day: string;
  suggestions: Omit<Suggestion, "generatedAt">[];
  chapters: ChapterSummary[];
  appendices: ReadonlyArray<{ number: number; title: string }>;
}) {
  const card = await dayVerseCard(suggestions, chapters);
  return (
    <Shelf label={DOCUMENTS.today} size="extraLarge" className="day-row">
      <DailyCard names={chapters.map((c) => c.title)} />
      <DayVerse day={day} card={card} chapters={chapters} />
      <ContinueTile chapters={chapters} appendices={appendices} />
    </Shelf>
  );
}
