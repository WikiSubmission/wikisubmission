import { Shell, Text } from "@ws/ui";
import { HistoryList } from "../../../components/history/history-list";
import { HISTORY } from "../../../content/history";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import {
  getAppendices,
  getChapters,
  toAppendixSummaries,
  toChapterSummaries,
} from "../../../lib/quran";
import { BASE, historyHref, plainState, readerStateFrom } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { QuranFrame } from "../_shell/frame";

const meta: PageMeta = {
  kind: "page",
  title: HISTORY,
  description:
    "What you have read and searched on WikiSubmission, the latest first, each opening where you left it.",
  path: historyHref(plainState),
  breadcrumbs: [
    ["Quran", BASE],
    [HISTORY, historyHref(plainState)],
  ],
  index: false,
};

export const metadata = pageMeta(meta);

/**
 * What the reader has read, listened to and searched, in the sheet: one list grouped by when, each
 * opening where it was left. A guest's is this browser's; signed in, it is the account's. The list
 * is read in the browser, so the page itself is the same for all.
 */
export default async function HistoryPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const state = readerStateFrom(quranQuery(await searchParams), { kind: "history" });
  const [chapters, appendices] = await Promise.all([getChapters(state.primary), getAppendices()]);
  return (
    <QuranFrame state={state} place={{ kind: "document", title: HISTORY }}>
      <JsonLd page={meta} />
      <Shell width="narrow" className="pb-lg">
        {/* The sheet's bar names the page; the heading stays for a screen reader. */}
        <Text as="h1" font="title" className="sr-only">
          {HISTORY}
        </Text>
        <HistoryList
          state={state}
          chapters={toChapterSummaries(chapters)}
          appendices={toAppendixSummaries(appendices)}
        />
      </Shell>
    </QuranFrame>
  );
}
