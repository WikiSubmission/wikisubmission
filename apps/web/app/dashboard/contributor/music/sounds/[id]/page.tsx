import { isUuid } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { soundPage } from "../../links";
import { soundRecords, studioMonth, trackLines } from "../../reads";
import { SoundPage } from "../../sound";

type Params = {
  params: Promise<{ id: string }>;
  /** The variant gone to from this one, which the page keeps in its address. */
  searchParams: Promise<{ variant?: string }>;
};

export async function generateMetadata({ params }: Pick<Params, "params">) {
  return pageMeta({
    kind: "page",
    title: "Preset",
    description:
      "One preset: whose work it follows, the samples it is trained on, what is heard in it and what never is, and the tracks made in it.",
    path: soundPage((await params).id),
    index: false,
  });
}

export default async function Sound({ params, searchParams }: Params) {
  const { id } = await params;
  await requireTool("music", soundPage(id));
  if (!isUuid(id)) notFound();
  const [sounds, month, { variant }] = await Promise.all([
    soundRecords(id),
    studioMonth(),
    searchParams,
  ]);
  if (!sounds.length) notFound();
  const tracks = await trackLines({ sounds: sounds.map((s) => s.id) });
  return <SoundPage key={id} first={variant ?? id} sounds={sounds} tracks={tracks} month={month} />;
}
