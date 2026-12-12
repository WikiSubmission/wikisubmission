import { ButtonLink, Card, HStack, Page, PageHeader, Pill, Text, VStack } from "@ws/ui";
import { ShelfName } from "../../components/shelf-name";
import { BOOK_SHORT } from "../../content/quran";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { getAppendices, getChapters } from "../../lib/quran";
import { chaptersHref, indexHref, plainState, searchHref, topicsHref } from "../../lib/reader/href";
import { homedGroup } from "../../lib/site-groups";
import { ContinueTile } from "../quran/_explore/continue-tile";

const group = homedGroup("scripture");

const meta: PageMeta = {
  kind: "page",
  title: group.label,
  description:
    "The scriptures WikiSubmission publishes, starting with the Quran, the Final Testament, to read, study and search in several languages.",
  path: group.home,
  image: { kind: "page", p: "scripture" },
  breadcrumbs: [[group.label, group.home]],
};
export const metadata = pageMeta(meta);

export default async function Scripture() {
  const [chapters, appendices] = await Promise.all([getChapters("english"), getAppendices()]);
  return (
    <Page header={<PageHeader title={group.label} />}>
      <JsonLd page={meta} />
      <VStack spacing="lg">
        <Card padding="lg">
          <VStack spacing="lg">
            <ShelfName
              title={`Quran, ${BOOK_SHORT}`}
              font="title"
              level="h2"
              href={indexHref(plainState)}
            />
            <HStack wrap>
              <ContinueTile shortcut chapters={chapters} appendices={appendices} />
              <ButtonLink href={chaptersHref(plainState)}>Chapters</ButtonLink>
              <ButtonLink href={topicsHref(plainState)}>Topics</ButtonLink>
              <ButtonLink href={searchHref(plainState, "")}>Search</ButtonLink>
            </HStack>
          </VStack>
        </Card>
        <Text as="h2" font="heading" color="tertiary" aria-disabled="true">
          Old & New Testament{" "}
          <span className="heading-mark ms-xs inline-flex">
            <Pill>Coming soon</Pill>
          </span>
        </Text>
      </VStack>
    </Page>
  );
}
