import { requireTool, toolMeta } from "../../../_frame/access";
import { Named } from "../named";
import { genreLines } from "../reads";

export const metadata = toolMeta("music-genres");

export default async function GenresPage() {
  await requireTool("music-genres");
  return <Named kind="genre" all={await genreLines()} />;
}
