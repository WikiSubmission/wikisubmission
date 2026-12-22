import { atLeast, isUuid } from "@ws/db";
import { requireTool, toolMeta } from "../../_frame/access";
import { MusicHome } from "./home";
import { artistLines, genreLines, soundLines, studioMonth, trackLines } from "./reads";

export const metadata = toolMeta("music");

export default async function MusicPage({
  searchParams,
}: {
  searchParams: Promise<{ sound?: string | string[] }>;
}) {
  const { viewer } = await requireTool("music");
  const [tracks, sounds, artists, genres, month, { sound }] = await Promise.all([
    trackLines(),
    soundLines(),
    artistLines(),
    genreLines(),
    studioMonth(),
    searchParams,
  ]);
  return (
    <MusicHome
      tracks={tracks}
      sounds={sounds}
      artists={artists}
      genres={genres}
      month={month}
      sets={atLeast(viewer.role, "admin")}
      sound={typeof sound === "string" && isUuid(sound) ? sound : null}
    />
  );
}
