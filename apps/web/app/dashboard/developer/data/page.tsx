import { authClient } from "../../../../lib/auth/server";
import { requireTool, toolMeta } from "../../_frame/access";
import { chapterChoices, chapterLines, findLines } from "./reads";
import { VerseTable } from "./verse-table";

export const metadata = toolMeta("data-quran");

/** The first sura's verses, or, with words to find, the verses whose English holds them. */
export default async function DataQuranPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireTool("data-quran");
  const q = (await searchParams).q?.trim().slice(0, 200) ?? "";
  const db = await authClient();
  const [chapters, lines] = await Promise.all([
    chapterChoices(db),
    q ? findLines(db, q) : chapterLines(db, 1),
  ]);
  return <VerseTable chapter={q ? null : 1} chapters={chapters} lines={lines} query={q} />;
}
