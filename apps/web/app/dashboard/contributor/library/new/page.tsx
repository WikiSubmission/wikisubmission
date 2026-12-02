import { libraryLeaves, libraryShelves } from "@ws/db";
import { authClient } from "../../../../../lib/auth/server";
import { readAll } from "../../../../../lib/dashboard/read-all";
import { toolById } from "../../../../../lib/dashboard/tools";
import { requireTool } from "../../../_frame/access";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { AddWorkForm } from "./add-form";

/** Add a work, opened from + Work over the list, on the shelf the list was showing. */
export default async function AddPage({
  searchParams,
}: {
  searchParams: Promise<{ shelf?: string }>;
}) {
  await requireTool("library-works");
  const db = await authClient();
  const [sections, kinds] = await Promise.all([
    libraryShelves(db),
    readAll((from, to) =>
      db.from("library_catalog").select("shelf_id,format").order("id").range(from, to),
    ),
  ]);
  // The kind each shelf mostly holds, which a work added to it starts as.
  const tally: Record<string, Record<string, number>> = {};
  for (const k of kinds) {
    if (!k.shelf_id || !k.format) continue;
    tally[k.shelf_id] ??= {};
    const t = tally[k.shelf_id] as Record<string, number>;
    t[k.format] = (t[k.format] ?? 0) + 1;
  }
  const formats = Object.fromEntries(
    Object.entries(tally).map(([shelf, t]) => [
      shelf,
      Object.entries(t).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "document",
    ]),
  );
  const leaves = sections.flatMap(libraryLeaves);
  const asked = (await searchParams).shelf;
  const shelf = leaves.find((l) => l.id === asked)?.id ?? leaves[0]?.id ?? "";
  return (
    <>
      <SheetTitle title="Add a work" />
      <AddWorkForm
        sections={sections}
        shelf={shelf}
        formats={formats}
        cancelHref={toolById("library-works").href}
      />
    </>
  );
}
