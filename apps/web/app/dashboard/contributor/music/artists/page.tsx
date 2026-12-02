import { requireTool, toolMeta } from "../../../_frame/access";

export const metadata = toolMeta("music-artists");

/** The artists are the base its layout draws; none is open in the sheet. */
export default async function ArtistsPage() {
  await requireTool("music-artists");
  return null;
}
