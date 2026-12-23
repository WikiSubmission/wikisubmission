import { requireTool, toolMeta } from "../../../_frame/access";
import { Named } from "../named";
import { artistLines } from "../reads";

export const metadata = toolMeta("music-artists");

export default async function ArtistsPage() {
  await requireTool("music-artists");
  return <Named kind="artist" all={await artistLines()} />;
}
