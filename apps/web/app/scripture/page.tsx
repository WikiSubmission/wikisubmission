import { Page, PageHeader, Pill, Text, VStack } from "@ws/ui";
import { ShelfName } from "../../components/shelf-name";
import { BOOK_SHORT } from "../../content/quran";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { indexHref, plainState } from "../../lib/reader/href";
import { homedGroup } from "../../lib/site-groups";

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
 * Scripture's own page, the navbar's group's press: each book the group holds as a heading alone,
 * the way to its front with its chevron (`ShelfName`), the Quran first; then the Old and New
 * Testament, named with a Coming soon pill in the chevron's place and no link until it is built.
 */
export default function Scripture() {
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="meridians">
      <JsonLd page={meta} />
      <VStack spacing="lg">
        <ShelfName href={indexHref(plainState)} title={BOOK_SHORT} font="title" level="h2" />
        {/* Not yet a way anywhere: its words in the third ink, as a control that cannot be pressed
            stands, and its pill inline at the small letters' middle, as the chevron above (`heading-mark`). */}
        <Text as="h2" font="title" color="tertiary" aria-disabled="true">
          Old & New Testament{" "}
          <span className="heading-mark ms-xs inline-flex">
            <Pill>Coming soon</Pill>
          </span>
        </Text>
      </VStack>
    </Page>
  );
}
