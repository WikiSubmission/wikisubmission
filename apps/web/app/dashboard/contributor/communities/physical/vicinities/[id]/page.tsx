import { notFound } from "next/navigation";
import { VICINITY_ID } from "../../../../../../../lib/communities/vicinities";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { EditGate } from "../../../../../_frame/edit-gate";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { vicinitySheetHref } from "../../../links";
import { allVicinities, communities } from "../../../reads";
import { VicinitySheet } from "./vicinity-sheet";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Vicinity",
    description: "One wider place communities share: its name, its picture and its communities.",
    path: vicinitySheetHref(decodeURIComponent((await params).id)),
    index: false,
  });
}

/**
 * One vicinity, in the sheet over Vicinities: its name and picture, which whoever keeps its
 * communities changes, and the communities it holds, each opening its own sheet.
 */
export default async function VicinityPage({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  if (!VICINITY_ID.test(id)) notFound();
  await requireTool("physical", vicinitySheetHref(id));
  const [vicinities, places] = await Promise.all([allVicinities(), communities()]);
  const vicinity = vicinities.find((v) => v.id === id);
  if (!vicinity) notFound();
  const members = places
    .filter((c) => c.vicinity === id)
    .map((c) => ({ id: c.id, name: c.locality || c.name, image: c.image_url }));
  return (
    <>
      <SheetTitle title={vicinity.title} caption="Vicinity" />
      <EditGate concern="communities">
        <VicinitySheet vicinity={vicinity} members={members} />
      </EditGate>
    </>
  );
}
