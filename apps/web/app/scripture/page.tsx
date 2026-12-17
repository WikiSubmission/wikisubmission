import { Band, Bands, Page, PageHeader } from "@ws/ui";
import { drawSubjects, TopicShelf } from "../../components/book-shelves";
import { GroupDirectory } from "../../components/group-directory";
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
          <GroupDirectory group={group} />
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
