import { isUuid } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { trackPage } from "../links";
import { artistLines, genreLines, soundLines, studioMonth, trackRecord } from "../reads";
import { TrackPage } from "../track";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Track",
    description:
      "One track: its cover, who it is by and how it was made, its takes and its words, and whether listeners hear it.",
    path: trackPage((await params).id),
    index: false,
  });
}

export default async function Track({ params }: Params) {
  const { id } = await params;
  await requireTool("music", trackPage(id));
  if (!isUuid(id)) notFound();
  const [track, artists, genres, sounds, month] = await Promise.all([
    trackRecord(id),
    artistLines(),
    genreLines(),
    soundLines(),
    studioMonth(),
  ]);
  if (!track) notFound();
  return (
    <TrackPage
      key={id}
      track={track}
      artists={artists}
      genres={genres}
      sounds={sounds}
      month={month}
    />
  );
}
