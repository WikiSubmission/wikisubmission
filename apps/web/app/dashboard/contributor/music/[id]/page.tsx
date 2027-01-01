import { notFound } from "next/navigation";
import { addressed } from "../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { trackPage } from "../links";
import { artistLines, genreLines, trackRecord } from "../reads";
import { TrackPage } from "../track";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Track",
    description:
      "One track: its cover, who it is by, its recording and its lyrics, and whether listeners hear it.",
    path: trackPage({ code: (await params).id }),
    index: false,
  });
}

export default async function Track({ params }: Params) {
  const asked = (await params).id;
  await requireTool("music", trackPage({ code: asked }));
  const id = await addressed("music_tracks", asked);
  const [track, artists, genres] = await Promise.all([
    trackRecord(id),
    artistLines(),
    genreLines(),
  ]);
  if (!track) notFound();
  return <TrackPage key={id} track={track} artists={artists} genres={genres} />;
}
