import { notFound, redirect } from "next/navigation";
import { addressed } from "../../../../lib/dashboard/codes";
import { requireTool, toolMeta } from "../../_frame/access";
import { CollectionPage } from "./collection";
import { StudioHome } from "./home";
import { filtersOf, studioHome as front } from "./links";
import { MANY, studioCollection, studioHome, studioSaid } from "./reads";

export const metadata = toolMeta("studio");

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { viewer } = await requireTool("studio");
  const given = await searchParams;
  const filters = filtersOf(given);
  // The frame reads the address too: one that names no category or collection is the front's.
  if ((given.shelf && !filters.shelf) || (given.collection && !filters.album)) redirect(front);
  if (!filters.album)
    return <StudioHome {...(await studioHome(filters, viewer.id))} filters={filters} size={MANY} />;
  const id = await addressed("studio_albums", String(given.collection));
  const [held, said] = await Promise.all([studioCollection(id, filters, viewer.id), studioSaid()]);
  if (!held) notFound();
  return <CollectionPage key={id} {...held} said={said} filters={filters} account={viewer.id} />;
}
