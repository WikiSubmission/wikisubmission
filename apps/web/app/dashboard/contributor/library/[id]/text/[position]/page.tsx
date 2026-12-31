import { libraryWork } from "@ws/db";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../../lib/auth/server";
import { addressed } from "../../../../../../../lib/dashboard/codes";
import { requireTool, toolMeta } from "../../../../../_frame/access";
import { PartPage } from "../../../text";

/** One part of a work's text, changed on a page of its own. */
export const metadata = toolMeta("library-works");

export default async function LibraryPartPage({
  params,
}: {
  params: Promise<{ id: string; position: string }>;
}) {
  await requireTool("library-works");
  const { id: asked, position } = await params;
  const at = Number(position);
  if (!Number.isInteger(at) || at < 0) notFound();
  const id = await addressed("library_works", asked);
  const db = await authClient();
  const [{ work }, part, after] = await Promise.all([
    libraryWork(db, id),
    db.from("library_text_parts").select("*").eq("work_id", id).eq("position", at).maybeSingle(),
    // Whether a part follows, so the way on is offered only where there is one.
    db
      .from("library_text_parts")
      .select("id", { count: "exact", head: true })
      .eq("work_id", id)
      .eq("position", at + 1),
  ]);
  if (part.error) throw part.error;
  if (!work || !part.data) notFound();
  return <PartPage key={part.data.id} work={work} part={part.data} more={!!after.count} />;
}
