import { Shell, Text } from "@ws/ui";
import { BookmarkList } from "../../../components/bookmarks/bookmark-list";
import { BOOKMARKS } from "../../../content/bookmarks";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import {
  getAppendices,
  getChapters,
  toAppendixSummaries,
  toChapterSummaries,
} from "../../../lib/quran";
import { BASE, bookmarksHref, plainState, readerStateFrom } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { QuranFrame } from "../_shell/frame";

const meta: PageMeta = {
  kind: "page",
  title: BOOKMARKS,
  description:
    "The verses, suras, appendices and Library works you keep on WikiSubmission, the latest kept first, each opening where it was kept.",
  path: bookmarksHref(plainState),
  breadcrumbs: [
    ["Quran", BASE],
    [BOOKMARKS, bookmarksHref(plainState)],
  ],
  index: false,
};

export const metadata = pageMeta(meta);

/**
 * The reader's bookmarks, in the sheet: verses, suras, appendices and Library works, a group each,
 * the latest kept first, each opening what it keeps. A guest's are this browser's; signed in,
 * they are the account's. The list is read in the browser, so the page itself is the same for all.
 */
export default async function BookmarksPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const state = readerStateFrom(quranQuery(await searchParams), { kind: "bookmarks" });
  const [chapters, appendices] = await Promise.all([getChapters(state.primary), getAppendices()]);
  return (
    <QuranFrame state={state} place={{ kind: "document", title: BOOKMARKS }}>
      <JsonLd page={meta} />
      <Shell width="narrow" className="pb-lg">
        {/* The sheet's bar names the page; the heading stays for a screen reader. */}
        <Text as="h1" font="title" className="sr-only">
          {BOOKMARKS}
        </Text>
        <BookmarkList
          state={state}
          chapters={toChapterSummaries(chapters)}
          appendices={toAppendixSummaries(appendices)}
        />
      </Shell>
    </QuranFrame>
  );
}
