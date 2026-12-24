import { notFound } from "next/navigation";
import { requireTool, toolMeta } from "../../_frame/access";
import { CollectionPage } from "./collection";
import { StudioHome } from "./home";
import { filtersOf } from "./links";
import { MANY, studioCollection, studioHome, studioSaid } from "./reads";

export const metadata = toolMeta("studio");

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { viewer } = await requireTool("studio");
  const filters = filtersOf(await searchParams);
  if (!filters.album)
    return <StudioHome {...(await studioHome(filters, viewer.id))} filters={filters} size={MANY} />;
  const [held, said] = await Promise.all([
    studioCollection(filters.album, filters, viewer.id),
    studioSaid(),
  ]);
  if (!held) notFound();
  return (
    <CollectionPage
      key={filters.album}
      {...held}
      said={said}
      filters={filters}
      account={viewer.id}
    />
  );
}
