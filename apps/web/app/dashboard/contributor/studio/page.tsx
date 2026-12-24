import { requireTool, toolMeta } from "../../_frame/access";
import { StudioHome } from "./home";
import { filtersOf } from "./links";
import { MANY, studioShelves } from "./reads";

export const metadata = toolMeta("studio");

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { viewer } = await requireTool("studio");
  const filters = filtersOf(await searchParams);
  return (
    <StudioHome
      shelves={await studioShelves(filters)}
      filters={filters}
      size={MANY}
      account={viewer.id}
    />
  );
}
