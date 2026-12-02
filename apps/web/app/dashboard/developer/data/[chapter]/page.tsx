import { parseChapter } from "@ws/quran";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../lib/auth/server";
import { requireTool, toolMeta } from "../../../_frame/access";
import { chapterChoices, chapterHref, chapterLines } from "../reads";
import { VerseTable } from "../verse-table";

export const metadata = toolMeta("data-quran");

/** One sura's verses: a view of the table, which a verse's sheet rises over. */
export default async function DataChapterPage({
  params,
}: {
  params: Promise<{ chapter: string }>;
}) {
  const raw = (await params).chapter;
  const chapter = parseChapter(raw);
  await requireTool("data-quran", chapter ? chapterHref(chapter) : undefined);
  if (!chapter || String(chapter) !== raw) notFound();
  const db = await authClient();
  const [chapters, lines] = await Promise.all([chapterChoices(db), chapterLines(db, chapter)]);
  return <VerseTable chapter={chapter} chapters={chapters} lines={lines} />;
}
