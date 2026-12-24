import { notFound } from "next/navigation";
import { requireTool, toolMeta } from "../../_frame/access";
import { MOST_TOGETHER } from "./filing";
import { StudioHome } from "./home";
import { filtersOf } from "./links";
import { MANY, studioAlbum, studioHome } from "./reads";

export const metadata = toolMeta("studio");

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { viewer } = await requireTool("studio");
  const filters = filtersOf(await searchParams);
  if (filters.album) {
    const album = await studioAlbum(filters.album, filters);
    if (!album) notFound();
    return (
      <StudioHome
        any
        recent={[]}
        shelves={[]}
        album={album}
        filters={filters}
        size={MOST_TOGETHER}
        account={viewer.id}
      />
    );
  }
  const held = await studioHome(filters);
  return <StudioHome {...held} album={null} filters={filters} size={MANY} account={viewer.id} />;
}
