import { Shell, Text } from "@ws/ui";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { getTopics } from "../../../../lib/quran/topics";
import { BASE, plainState, readerStateFrom, topicsHref } from "../../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../../lib/reader/params";
import { QuranFrame } from "../../_shell/frame";
import { TopicGrid } from "./topic-grid";
import { TopicList } from "./topic-list";

const meta: PageMeta = {
  kind: "page",
  title: "Topics",
  description:
    "The Library's topics: what Dr. Khalifa's work and the community's writing teach on each, with the words that establish it.",
  path: topicsHref(plainState),
  image: { kind: "page", p: "topics" },
  breadcrumbs: [
    ["Quran", BASE],
    ["Topics", topicsHref(plainState)],
  ],
};

export const metadata = pageMeta(meta);
export const dynamic = "force-dynamic";

/**
 * Every topic at once, in the sheet, as a directory: a row each with how many positions readers
 * may see under it and how many works are filed there, found by name. A row opens the topic.
 * Every kind together, none named apart. `?view=grid`, from the Explore title, sets them as tiles
 * (`TopicGrid`), where the title's list glyph opens the directory.
 */
export default async function TopicsPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const state = readerStateFrom(quranQuery(raw), { kind: "topics" });
  const topics = await getTopics();
  const label = "Topics";
  return (
    <QuranFrame
      state={state}
      place={{
        kind: "passages",
        label,
        count: topics.length,
        caption: `${topics.length} ${label.toLowerCase()}`,
      }}
    >
      <JsonLd page={meta} />
      <Shell width="narrow" className="pb-lg">
        <Text as="h1" font="title" className="sr-only">
          {label}
        </Text>
        {raw.view === "grid" ? (
          <TopicGrid topics={topics} state={state} />
        ) : (
          <TopicList topics={topics} state={state} />
        )}
      </Shell>
    </QuranFrame>
  );
}
