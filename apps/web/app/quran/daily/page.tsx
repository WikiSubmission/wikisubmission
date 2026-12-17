import { site } from "@ws/site";
import { Shell, Text, VStack } from "@ws/ui";
import { Suspense } from "react";
import { DAILY } from "../../../content/daily";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { getChapters } from "../../../lib/quran";
import { BASE, readerStateFrom } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { QuranFrame } from "../_shell/frame";
import { DailyView } from "./_daily/daily";
import { SelectedDate } from "./_daily/selected-date";
import { Waiting } from "./_daily/states";

const meta: PageMeta = {
  kind: "page",
  title: DAILY.title,
  path: site.daily,
  description:
    "The day's reading of the Quran to learn, with cards to go through, the same for everyone: a passage chosen for its subject, or a topic across the Quran.",
  breadcrumbs: [
    ["Quran", BASE],
    [DAILY.title, site.daily],
  ],
};
export const metadata = pageMeta(meta);

/**
 * The Daily reading, in the Quran's sheet: the calendar and the day chosen, today being the
 * reader's own calendar's, read in the browser. Flashcards opens the deck over it, named in the
 * address (`?cards`).
 */
export default async function DailyPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const state = readerStateFrom(quranQuery(await searchParams), { kind: "daily" });
  const chapters = await getChapters("english");
  return (
    <QuranFrame state={state} place={{ kind: "document", title: DAILY.title }}>
      <JsonLd page={meta} />
      <Shell className="pb-lg" data-sheet-wide="">
        <VStack spacing="md">
          {/* The sheet's bar names the page; the heading stays for a screen reader. */}
          <Text as="h1" font="title" className="sr-only">
            {DAILY.title}
          </Text>
          <SelectedDate />
          <Suspense fallback={<Waiting />}>
            <DailyView initial={null} names={chapters.map((c) => c.title)} />
          </Suspense>
        </VStack>
      </Shell>
    </QuranFrame>
  );
}
