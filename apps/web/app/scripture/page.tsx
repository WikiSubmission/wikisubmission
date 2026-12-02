import { Page, PageHeader } from "@ws/ui";
import { GroupDirectory } from "../../components/group-directory";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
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

/** Scripture's own page: every book in the group as a large card, the navbar's group's press. */
export default function Scripture() {
  return (
    <Page header={<PageHeader title={group.label} lede={group.description} />} backdrop="meridians">
      <JsonLd page={meta} />
      <GroupDirectory group={group} />
    </Page>
  );
}
