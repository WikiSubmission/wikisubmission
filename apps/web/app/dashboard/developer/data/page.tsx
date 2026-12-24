import { authClient } from "../../../../lib/auth/server";
import { requireTool, toolMeta } from "../../_frame/access";
import { DataHome } from "./data-home";
import { chapterChoices, findLines } from "./reads";

export const metadata = toolMeta("data-quran");

/** The suras, or, with words to find, the verses whose English holds them. */
export default async function DataQuranPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireTool("data-quran");
  const q = (await searchParams).q?.trim().slice(0, 200) ?? "";
  const db = await authClient();
  const [chapters, found] = await Promise.all([chapterChoices(db), q ? findLines(db, q) : null]);
  return <DataHome key={q} chapters={chapters} found={found} query={q} />;
}
