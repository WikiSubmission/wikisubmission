import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { everyLocationHref } from "../../links";

export const metadata = pageMeta({
  kind: "page",
  title: "Addresses",
  description: "Every place the submitters' communities gather, and which communities meet there.",
  path: everyLocationHref,
  index: false,
});

/** Physical's Addresses view; its layout draws the list as the base, so the page itself is empty. */
export default async function AddressesView() {
  await requireTool("physical", everyLocationHref);
  return null;
}
