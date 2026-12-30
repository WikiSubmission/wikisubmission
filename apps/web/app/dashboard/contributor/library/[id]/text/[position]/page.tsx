import { libraryWork } from "@ws/db";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../../lib/auth/server";
import { addressed } from "../../../../../../../lib/dashboard/codes";
import { libraryLocation } from "../../../../../../../lib/library/labels";
import { requireTool } from "../../../../../_frame/access";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { PartEditor } from "../../../controls";
import { partHref, textHref } from "../../../links";

/** One part of a work's text, changed on a page of its own. */
export default async function PartPage({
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
  return (
    <>
      <SheetTitle
        title={
          libraryLocation(part.data) === `Part ${at + 1}`
            ? libraryLocation(part.data)
            : `Part ${at + 1}, ${libraryLocation(part.data).toLowerCase()}`
        }
        caption={work.title}
        back={{ href: textHref(work), label: "Text" }}
      />
      <PartEditor
        key={`${part.data.id}-${work.revision}`}
        work={work}
        part={part.data}
        previous={at > 0 ? { href: partHref(work, at - 1), label: `Part ${at}` } : undefined}
        next={after.count ? { href: partHref(work, at + 1), label: `Part ${at + 2}` } : undefined}
      />
    </>
  );
}
