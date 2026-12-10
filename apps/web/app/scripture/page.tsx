import { Page, PageHeader } from "@ws/ui";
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
 * home page, its heading the way to it, its shelves beneath, rather than a door of its own. The
 * Quran alone for now (`BookShelves`); the Bible joins it as its own shelves when it is built.
 */
export default function Scripture() {
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="meridians">
      <JsonLd page={meta} />
      <BookShelves font="title" onward />
    </Page>
  );
}
