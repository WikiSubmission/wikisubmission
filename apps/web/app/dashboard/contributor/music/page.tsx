import { requireTool, toolMeta } from "../../_frame/access";
import { MusicHome } from "./home";
import { trackLines } from "./reads";

export const metadata = toolMeta("music");

export default async function MusicPage() {
  await requireTool("music");
  return <MusicHome tracks={await trackLines()} />;
}
