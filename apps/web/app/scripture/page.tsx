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
 * Scripture's own page, the navbar's group's press: the title on the flourish, the drawing the
 * Quran's front and a shared chat open on, so it reads as the page's name and not as one more
 * book beneath it; then each book the group holds as a heading alone, a step below the title,
 * the way to its front with its chevron (`ShelfName`), the Quran first; then the Old and New
 * Testament, named with a Coming soon pill in the chevron's place and no link until it is built.
 */
export default function Scripture() {
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="flourish">
      <JsonLd page={meta} />
      <VStack spacing="md">
        <ShelfName href={indexHref(plainState)} title={BOOK_SHORT} font="heading" level="h2" />
        {/* Not yet a way anywhere: its words in the third ink, as a control that cannot be pressed
            stands, and its pill inline at the small letters' middle, as the chevron above (`heading-mark`). */}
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
