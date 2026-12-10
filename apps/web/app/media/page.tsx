import { EmptyState, Page, PageHeader } from "@ws/ui";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { tracks } from "../../lib/music/catalog";
import { homedGroup } from "../../lib/site-groups";
import { MusicShelf } from "../_landing/home-sections";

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
 * Media's own page, the navbar's group's press: what the group holds as it stands on the home
 * page, its heading the way to it, its row beneath, rather than a door of its own. Music alone for
 * now (`MusicShelf`); the Archive joins it as a row of its own when it is live.
 */
export default async function Media() {
  const list = await tracks().catch(() => []);
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="echo">
      <JsonLd page={meta} />
      {list.length ? (
        <MusicShelf tracks={list} font="title" onward />
      ) : (
        <EmptyState>Nothing to hear yet.</EmptyState>
      )}
    </Page>
  );
}
