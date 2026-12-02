import { notFound } from "next/navigation";
import { mayContribute } from "../../../../../lib/dashboard/contributions-server";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { newTrackHref } from "../links";
import { artistLines, genreLines } from "../reads";
import { TrackComposer } from "./track-composer";

export const metadata = pageMeta({
  kind: "page",
  title: "New track",
  description:
    "A new track in steps: its recording, what it is and who it is by, why it may be shared, and a last look before it is added.",
  path: newTrackHref,
  index: false,
});

/** A new track, in the sheet over the list, for whoever may edit the music. */
export default async function NewTrack() {
  const { tool } = await requireTool("music-tracks", newTrackHref);
  if (!(await mayContribute("music"))) notFound();
  const [artists, genres] = await Promise.all([artistLines(), genreLines()]);
  return (
    <>
      <SheetTitle title="New track" />
      <TrackComposer
        done={tool.href}
        artists={artists.map((a) => ({ id: a.id, name: a.name }))}
        genres={genres.map((g) => ({ id: g.id, name: g.name }))}
      />
    </>
  );
}
