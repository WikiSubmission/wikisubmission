import { notFound, redirect } from "next/navigation";
import { justMade } from "../../../../../lib/dashboard/coded";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { getChapters } from "../../../../../lib/quran";
import { requireTool } from "../../../_frame/access";
import { MOST_TOGETHER, readable } from "../filing";
import { filePage, setPage } from "../links";
import { changeable, studioFilesAt, studioSaid } from "../reads";
import { SetPage } from "../set";

export const metadata = pageMeta({
  kind: "page",
  title: "Several files",
  description:
    "Several files in Studio set at once: what they are, who made them, how they may be used and what each is filed under.",
  path: setPage([]),
  index: false,
});

export default async function StudioSetPage({
  searchParams,
}: {
  searchParams: Promise<{ files?: string | string[] }>;
}) {
  const { files: asked } = await searchParams;
  const ids = [...new Set(typeof asked === "string" ? asked.split(",") : [])].slice(
    0,
    MOST_TOGETHER,
  );
  const { viewer } = await requireTool("studio", setPage(ids.map(justMade)));
  const [found, said, chapters] = await Promise.all([
    studioFilesAt(ids),
    studioSaid(),
    // Only what names an album numbered by chapter; without it the files are set all the same.
    getChapters("english").catch(() => []),
  ]);
  const files = changeable(found.filter(readable), said, viewer.id);
  const [first] = files;
  if (!first) notFound();
  if (files.length === 1) redirect(filePage(first));
  return (
    <SetPage key={ids.join()} files={files} said={said} chapters={chapters.map((c) => c.title)} />
  );
}
