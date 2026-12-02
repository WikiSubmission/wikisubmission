import { Page, PageHeader } from "@ws/ui";
import { GroupDirectory } from "../../components/group-directory";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { homedGroup } from "../../lib/site-groups";

const group = homedGroup("media");

const meta: PageMeta = {
  kind: "page",
  title: group.label,
  description:
    "What WikiSubmission shares to hear and watch, starting with music from the Submission community, free and without ads.",
  path: group.home,
  image: { kind: "page", p: "media" },
  breadcrumbs: [[group.label, group.home]],
};
export const metadata = pageMeta(meta);

/** Media's own page: everything in the group as a large card, the navbar's group's press. */
export default function Media() {
  return (
    <Page header={<PageHeader title={group.label} lede={group.description} />} backdrop="echo">
      <JsonLd page={meta} />
      <GroupDirectory group={group} />
    </Page>
  );
}
