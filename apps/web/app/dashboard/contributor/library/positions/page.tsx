import { authClient } from "../../../../../lib/auth/server";
import { requireTool, toolMeta } from "../../../_frame/access";
import { type PositionsFilters, positionsPage } from "./filters";
import { PositionsList } from "./positions-list";

export const metadata = toolMeta("library-positions");
export default async function PositionsPage({
  searchParams,
}: {
  searchParams: Promise<PositionsFilters>;
}) {
  await requireTool("library-positions");
  const filters = await searchParams;
  return (
    <PositionsList filters={filters} page={await positionsPage(await authClient(), filters)} />
  );
}
