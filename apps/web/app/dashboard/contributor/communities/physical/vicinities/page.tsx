import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { everyVicinityHref } from "../../links";

export const metadata = pageMeta({
  kind: "page",
  title: "Vicinities",
  description: "The wider places the submitters' communities share, and the communities in each.",
  path: everyVicinityHref,
  index: false,
});

/** Physical's Vicinities view; its layout draws the list as the base, so the page itself is empty. */
export default async function VicinitiesView() {
  await requireTool("physical", everyVicinityHref);
  return null;
}
