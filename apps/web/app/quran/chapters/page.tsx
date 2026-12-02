import { Shell, Text } from "@ws/ui";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { getChapters, toChapterSummaries } from "../../../lib/quran";
import { BASE, chaptersHref, plainState, readerStateFrom } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { QuranFrame } from "../_shell/frame";
import { SuraGrid } from "./sura-grid";

const meta: PageMeta = {
  kind: "page",
  title: "Suras",
  description:
    "All 114 suras of the Quran, each by its number, its name and its Arabic transliteration, opening in the reader.",
  path: chaptersHref(plainState),
  image: { kind: "page", p: "suras" },
  breadcrumbs: [
    ["Quran", BASE],
    ["Suras", chaptersHref(plainState)],
  ],
};

export const metadata = pageMeta(meta);

/**
 * Every sura at once, in the sheet, a poster each as the appendices' sheet sets its documents
 * (`SuraGrid`), or a row each where `?view=list` asks (the front page's list glyph), found by
 * number or either name. Named in the reader's primary language, as the reader names them.
 */
export default async function ChaptersPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const state = readerStateFrom(quranQuery(raw), { kind: "chapters" });
  const chapters = await getChapters(state.primary);
  return (
    <QuranFrame state={state} place={{ kind: "chapters", count: chapters.length }}>
      <JsonLd page={meta} />
      <Shell width="narrow" className="pt-md pb-lg">
        {/* The sheet's bar names the page; the heading stays for a screen reader. */}
        <Text as="h1" font="title" className="sr-only">
          Suras
        </Text>
        <SuraGrid
          chapters={toChapterSummaries(chapters)}
          state={state}
          list={raw.view === "list"}
        />
      </Shell>
    </QuranFrame>
  );
}
