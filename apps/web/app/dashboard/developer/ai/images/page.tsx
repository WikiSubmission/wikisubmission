import { redirect } from "next/navigation";
import { toolById } from "../../../../../lib/dashboard/tools";
import { requireTool } from "../../../_frame/access";

/** Old links still open the studio at its new home. */
export default async function ImagesRedirect({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  await requireTool("graphics");
  const { run } = await searchParams;
  const target = toolById("graphics").href;
  redirect(run ? `${target}?${new URLSearchParams({ run })}` : target);
}
