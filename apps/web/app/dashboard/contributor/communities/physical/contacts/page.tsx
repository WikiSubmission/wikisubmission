import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { everyContactHref } from "../../links";

export const metadata = pageMeta({
  kind: "page",
  title: "Contacts",
  description: "Everyone to reach across the submitters' communities, and whom each answers for.",
  path: everyContactHref,
  index: false,
});

/** Physical's Contacts view; its layout draws the list as the base, so the page itself is empty. */
export default async function ContactsView() {
  await requireTool("physical", everyContactHref);
  return null;
}
