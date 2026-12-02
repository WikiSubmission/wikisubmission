import { requireTool, toolMeta } from "../../_frame/access";

export const metadata = toolMeta("music-tracks");

/** The tracks are the base its layout draws; none is open in the sheet. */
export default async function TracksPage() {
  await requireTool("music-tracks");
  return null;
}
