import { notFound } from "next/navigation";
import { isDay } from "../../../../../../lib/daily/days";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { DaySheet } from "../../day-sheet";
import { targetHref } from "../../links";
import { type WriterId, writerById } from "../../writers";

type Params = { params: Promise<{ writer: string; target: string }> };

export async function generateMetadata({ params }: Params) {
  const { writer, target } = await params;
  return pageMeta({
    kind: "page",
    title: "Written ahead",
    description:
      "One target a writer keeps written: for the Daily reading, a day's title, verse, study and cards as written, to write again with a note.",
    path: targetHref(writer, target),
    index: false,
  });
}

/** Each writer's sheet for one of its targets, by its id, as its list in the panel is. */
const SHEETS = {
  today: { valid: isDay, Sheet: DaySheet },
} satisfies Record<WriterId, { valid: (target: string) => boolean; Sheet: typeof DaySheet }>;

/** One of a writer's targets in the sheet over the writers. */
export default async function TargetSheet({ params }: Params) {
  const { writer: id, target } = await params;
  await requireTool("writers", targetHref(id, target));
  const writer = writerById(id);
  if (!writer) notFound();
  const { valid, Sheet } = SHEETS[writer.id];
  if (!valid(target)) notFound();
  return <Sheet writer={writer} target={target} />;
}
