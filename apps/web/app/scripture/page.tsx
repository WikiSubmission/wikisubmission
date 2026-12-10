import { HStack, Page, PageHeader, Pill, Text, VStack } from "@ws/ui";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { homedGroup } from "../../lib/site-groups";
import { BookShelves } from "../_landing/home-sections";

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

/**
 * Scripture's own page, the navbar's group's press: each book the group holds as it stands on the
 * home page, its heading the way to it, its shelves beneath, rather than a door of its own: the
 * Quran (`BookShelves`), then the Old and New Testament named and marked Coming soon, no link
 * until it is built, when its own shelves take the heading's place.
 */
export default function Scripture() {
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="meridians">
      <JsonLd page={meta} />
      <VStack spacing="xl">
        <BookShelves font="title" onward />
        <HStack spacing="sm" alignment="center">
          <Text as="h2" font="title">
            Old & New Testament
          </Text>
          <Pill>Coming soon</Pill>
        </HStack>
      </VStack>
    </Page>
  );
}
