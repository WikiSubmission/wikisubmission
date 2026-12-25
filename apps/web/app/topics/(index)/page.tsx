import { Page, PageHeader } from "@ws/ui";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { topicSort } from "../../../lib/quran/topic-order";
import { getTopics } from "../../../lib/quran/topics";
import { plainState, readerStateFrom, topicsHref } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { TopicDirectory } from "./topic-directory";

const meta: PageMeta = {
  kind: "page",
  title: "Topics",
  shareTitle: "Topics in the Quran and the Library",
  description:
    "The Library's topics: what Dr. Khalifa's work and the community's writing teach on each, with the words that establish it.",
  path: topicsHref(plainState),
  image: { kind: "page", p: "topics" },
  breadcrumbs: [["Topics", topicsHref(plainState)]],
};

export const metadata = pageMeta(meta);
export const dynamic = "force-dynamic";

/**
 * Every topic, every kind together, across the page's width: tiles, or a list with how many
 * statements readers may see under each and how many works are filed there (`TopicDirectory`).
 */
export default async function TopicsPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const state = readerStateFrom(quranQuery(raw));
  const topics = await getTopics();
  return (
    <Page header={<PageHeader title="Topics" />} backdrop="meridians">
      <JsonLd page={meta} />
      <TopicDirectory
        topics={topics}
        state={state}
        sort={topicSort(raw.sort)}
        view={raw.view === "list" ? "list" : "grid"}
      />
    </Page>
  );
}
