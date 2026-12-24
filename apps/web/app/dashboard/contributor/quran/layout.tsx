import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";

/**
 * The Quran section, where contributors grow the Quran's data: Translations, each language
 * written verse by verse, and Recitations, each reciter's files. A language, a verse, a recitation
 * and its suras are pages of their own. Correcting what is stored is Data's (developer/data).
 */
export default async function QuranLayout({ children }: { children: ReactNode }) {
  await requireTab("quran");
  return (
    <TabMain>
      <ToolPanel>{children}</ToolPanel>
    </TabMain>
  );
}
