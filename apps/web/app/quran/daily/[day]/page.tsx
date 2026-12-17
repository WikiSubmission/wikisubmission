import { site } from "@ws/site";
import { Shell, Text, VStack } from "@ws/ui";
import { Suspense } from "react";
import { DAILY } from "../../../../content/daily";
import { longDay } from "../../../../lib/format";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { getChapters } from "../../../../lib/quran";
import { BASE, readerStateFrom } from "../../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../../lib/reader/params";
import { QuranFrame } from "../../_shell/frame";
import { DailyView } from "../_daily/daily";
import { SelectedDate } from "../_daily/selected-date";
import { Waiting } from "../_daily/states";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ day: string }>; searchParams: Promise<RawQuery> };

/** A day of the calendar; its address is one of many, so it stays out of search results. */
const describe = (day: string): PageMeta => {
  const path = `${site.daily}/${day}`;
  return {
    kind: "page",
    title: longDay(day),
    path,
    description: `The Daily reading of ${longDay(day)}: its passage of the Quran to learn again and its cards to go through, each answer shown with its verses.`,
    breadcrumbs: [
      ["Quran", BASE],
      [DAILY.title, site.daily],
      [longDay(day), path],
    ],
    index: false,
  };
};

export async function generateMetadata({ params }: Props) {
  return pageMeta(describe((await params).day));
}

/** The Daily reading with an earlier day chosen. */
export default async function DailyDayPage({ params, searchParams }: Props) {
  const { day } = await params;
  const state = readerStateFrom(quranQuery(await searchParams), { kind: "daily", day });
  const chapters = await getChapters("english");
  return (
    <QuranFrame state={state} place={{ kind: "document", title: DAILY.title }}>
      <JsonLd page={describe(day)} />
      <Shell className="pb-lg" data-sheet-wide="">
        <VStack spacing="md">
          {/* The sheet's bar names the page; the heading stays for a screen reader. */}
          <Text as="h1" font="title" className="sr-only">
            {DAILY.title}
          </Text>
          <SelectedDate />
          <Suspense fallback={<Waiting />}>
            <DailyView initial={day} names={chapters.map((c) => c.title)} />
          </Suspense>
        </VStack>
      </Shell>
    </QuranFrame>
  );
}
