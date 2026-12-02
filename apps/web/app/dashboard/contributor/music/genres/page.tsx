import { requireTool, toolMeta } from "../../../_frame/access";

export const metadata = toolMeta("music-genres");

/** The genres are the base its layout draws; none is open in the sheet. */
export default async function GenresPage() {
  await requireTool("music-genres");
  return null;
}
