import { site } from "@ws/site";
import { Band, Bands, Page, PageHeader, VStack } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { AppButtons } from "../../components/app-store-badge";
import { AskSection } from "../../components/ask-section";
import { drawSubjects, TopicShelf } from "../../components/book-shelves";
import { GroupDirectory } from "../../components/group-directory";
import { ShelfName } from "../../components/shelf-name";
import { aiConfigured } from "../../lib/ai";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { homedGroup } from "../../lib/site-groups";

const group = homedGroup("scripture");

const meta: PageMeta = {
  kind: "page",
  title: group.label,
  description: "Read and search the Quran in several languages, or explore its passages by topic.",
  path: group.home,
  image: { kind: "page", p: "scripture" },
  breadcrumbs: [[group.label, group.home]],
};
export const metadata = pageMeta(meta);

export default async function Scripture() {
  const topics = await getTopicsOrNone();
  const subjects = drawSubjects(topics.filter((topic) => topic.passages > 0));
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="meridians">
      <JsonLd page={meta} />
      <Bands>
        <Band index={0}>
          {/* SubmissionAI stands with the Quran in the one section, where there is a chat. */}
          <VStack spacing="lg">
            <GroupDirectory
              group={group}
              picture={(link) => (link.href === "/quran" ? cover("introduction") : undefined)}
            />
            {aiConfigured ? <AskSection /> : null}
          </VStack>
        </Band>
        <Band index={1}>
          <VStack as="section" spacing="md" aria-labelledby="scripture-apps">
            <ShelfName id="scripture-apps" href={site.apps} title="Apps" font="title" level="h2" />
            <AppButtons />
          </VStack>
        </Band>
        {subjects.length ? (
          <Band index={2}>
            <TopicShelf id="scripture-topics" title="Topics" subjects={subjects} />
          </Band>
        ) : null}
      </Bands>
    </Page>
  );
}
