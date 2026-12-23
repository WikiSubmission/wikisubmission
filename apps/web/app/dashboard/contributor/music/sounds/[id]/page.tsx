import { isUuid } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { soundPage } from "../../links";
import { soundRecord, studioMonth, trackLines } from "../../reads";
import { SoundPage } from "../../sound";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Preset",
    description:
      "One preset: whose work it follows, the samples it is trained on, what is heard in it and what never is, and the tracks made in it.",
    path: soundPage((await params).id),
    index: false,
  });
}

export default async function Sound({ params }: Params) {
  const { id } = await params;
  await requireTool("music", soundPage(id));
  if (!isUuid(id)) notFound();
  const [sound, tracks, month] = await Promise.all([
    soundRecord(id),
    trackLines({ sound: id }),
    studioMonth(),
  ]);
  if (!sound) notFound();
  return <SoundPage key={id} sound={sound} tracks={tracks} month={month} />;
}
