import { site } from "@ws/site";
import { Page, PageHeader } from "@ws/ui";
import { ShelfName } from "../../components/shelf-name";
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

/**
 * Media's own page, the navbar's group's press: what the group holds as a heading alone, a step
 * below the title, the way to its front with its chevron (`ShelfName`). Music alone for now; the Archive joins it as a
 * heading of its own when it is live.
 */
export default function Media() {
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="echo">
      <JsonLd page={meta} />
      <ShelfName href={site.music} title="Music" font="heading" level="h2" />
    </Page>
  );
}
