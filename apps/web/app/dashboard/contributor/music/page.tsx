import { namedBy } from "@ws/db";
import { requireTool, toolMeta } from "../../_frame/access";
import { MusicHome } from "./home";
import { soundLines, trackLines } from "./reads";

export const metadata = toolMeta("music");

export default async function MusicPage({
  searchParams,
}: {
  searchParams: Promise<{ sound?: string | string[] }>;
}) {
  await requireTool("music");
  const [tracks, sounds, { sound }] = await Promise.all([trackLines(), soundLines(), searchParams]);
  const named = typeof sound === "string" ? namedBy(sound) : null;
  return (
    <MusicHome
      tracks={tracks}
      sounds={sounds}
      sound={(named && sounds.find((s) => s[named.by] === named.key)?.id) ?? null}
    />
  );
}
