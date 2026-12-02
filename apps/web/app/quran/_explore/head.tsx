import type { Suggestion } from "@ws/quran";
import { Shelf } from "@ws/ui";
import { DOCUMENTS } from "../../../content/quran";
import { getVerses } from "../../../lib/quran";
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
 * verse cannot be read, shows no verse card.
 */
export async function QuranHead({
  today,
  chapters,
  appendices,
}: {
  today: Pick<Suggestion, "title" | "chapter" | "verse"> | undefined;
  chapters: ChapterSummary[];
  appendices: ReadonlyArray<{ number: number; title: string }>;
}) {
  const words =
    today?.chapter && today.verse
      ? await getVerses(today.chapter, today.verse, today.verse).catch(() => [])
      : [];
  const verse = words[0];
  const sura = verse ? chapters.find((c) => c.number === verse.chapter) : undefined;
  return (
    <Shelf label={DOCUMENTS.today} size="extraLarge">
      <DailyCard names={chapters.map((c) => c.title)} />
      {verse && sura && today ? (
        <DayVerse
          theme={today.title || DOCUMENTS.today}
          today={{
            chapter: verse.chapter,
            verse: verse.verse,
            text: verse.plain,
            title: sura.title,
          }}
          chapters={chapters}
        />
      ) : null}
      <ContinueTile chapters={chapters} appendices={appendices} />
    </Shelf>
  );
}
