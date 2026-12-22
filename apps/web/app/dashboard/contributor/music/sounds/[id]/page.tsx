import { isUuid } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { soundPage } from "../../links";
import { soundRecord, trackLines } from "../../reads";
import { SoundPage } from "../../sound";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Sound",
    description:
      "One sound: what inspired it, what is heard in it and what never is, how fast it goes, how its covers look, and the tracks made in it.",
    path: soundPage((await params).id),
    index: false,
  });
}

export default async function Sound({ params }: Params) {
  const { id } = await params;
  await requireTool("music", soundPage(id));
  if (!isUuid(id)) notFound();
  const [sound, tracks] = await Promise.all([soundRecord(id), trackLines({ sound: id })]);
  if (!sound) notFound();
  return <SoundPage key={id} sound={sound} tracks={tracks} />;
}
