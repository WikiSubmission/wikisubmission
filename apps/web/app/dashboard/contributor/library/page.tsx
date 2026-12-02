import { authClient } from "../../../../lib/auth/server";
import { requireTool, toolMeta } from "../../_frame/access";
import { type WorksFilters, worksPage } from "./filters";
import { WorksList } from "./works-list";

export const metadata = toolMeta("library-works");
export default async function WorksPage({ searchParams }: { searchParams: Promise<WorksFilters> }) {
  await requireTool("library-works");
  const filters = await searchParams;
  return <WorksList filters={filters} page={await worksPage(await authClient(), filters)} />;
}
