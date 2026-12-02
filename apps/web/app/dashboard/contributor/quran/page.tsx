import { requireTool, toolMeta } from "../../_frame/access";

export const metadata = toolMeta("quran-translations");

/** The languages are the base its layout draws; none is open in the sheet. */
export default async function TranslationsPage() {
  await requireTool("quran-translations");
  return null;
}
