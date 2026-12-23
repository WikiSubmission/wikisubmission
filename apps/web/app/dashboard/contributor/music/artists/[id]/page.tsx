import { isUuid } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { ArtistPage } from "../../artist";
import { artistPage } from "../../links";
import { artistLines, trackLines } from "../../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Artist",
    description:
      "One artist tracks are credited to: their picture, their name, a few words about them, where they stand among the others, and their tracks.",
    path: artistPage((await params).id),
    index: false,
  });
}

export default async function Artist({ params }: Params) {
  const { id } = await params;
  await requireTool("music-artists", artistPage(id));
  if (!isUuid(id)) notFound();
  const [artists, tracks] = await Promise.all([artistLines(), trackLines({ artist: id })]);
  const artist = artists.find((a) => a.id === id);
  if (!artist) notFound();
  return <ArtistPage key={id} artist={artist} order={artists.map((a) => a.id)} tracks={tracks} />;
}
