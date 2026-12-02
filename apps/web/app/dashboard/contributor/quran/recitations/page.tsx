import { requireTool, toolMeta } from "../../../_frame/access";

export const metadata = toolMeta("quran-recitations");

/** The recitations are the base its layout draws; none is open in the sheet. */
export default async function RecitationsPage() {
  await requireTool("quran-recitations");
  return null;
}
