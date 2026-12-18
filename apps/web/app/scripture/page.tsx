import { Band, Bands, Page, PageHeader, Text, VStack } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { AppButtons } from "../../components/app-store-badge";
import { AskSection } from "../../components/ask-section";
import { drawSubjects, TopicShelf } from "../../components/book-shelves";
import { GroupDirectory } from "../../components/group-directory";
import { aiConfigured } from "../../lib/ai";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { homedGroup } from "../../lib/site-groups";

const group = homedGroup("scripture");
const biblePlanned = group.links.some(
  (link) => link.href === "/bible" && link.status === "planned",
);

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
    <Page
      header={
        <PageHeader
          title={group.label}
          lede="Freely access the scriptures of God in several languages"
        />
      }
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <Bands>
        <Band index={0}>
          <VStack spacing="lg">
            <VStack spacing="sm">
              <GroupDirectory
                group={group}
                picture={(link) => (link.href === "/quran" ? cover("introduction") : undefined)}
              />
              {biblePlanned ? (
                <Text font="subhead" color="secondary">
                  The Old and New Testaments are coming soon.
                </Text>
              ) : null}
            </VStack>
            {aiConfigured ? <AskSection /> : null}
            <VStack as="section" spacing="md" aria-labelledby="scripture-apps">
              <Text as="h2" font="title" id="scripture-apps">
                Apps
              </Text>
              <AppButtons />
            </VStack>
          </VStack>
        </Band>
        {subjects.length ? (
          <Band index={1}>
            <TopicShelf id="scripture-topics" title="Topics" subjects={subjects} />
          </Band>
        ) : null}
      </Bands>
    </Page>
  );
}
