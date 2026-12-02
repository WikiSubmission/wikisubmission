import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { EditGate } from "../../_frame/edit-gate";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { LanguagesBoard } from "./languages-board";
import { QuranRecords } from "./quran-records";
import { RecitationsBoard } from "./recitations-board";

/**
 * The Quran section, where contributors grow the Quran's data: Translations, each language
 * written verse by verse, and Recitations, each reciter's files. A language or a recitation is a
 * sheet over its table. Correcting what is stored is Data's (developer/data).
 */
export default async function QuranLayout({ children }: { children: ReactNode }) {
  await requireTab("quran");
  return (
    <TabMain>
      <ToolPanel>
        <QuranRecords
          languages={
            // Each language asks for itself at its row, so the trail carries no Request to edit.
            <EditGate concern="quran-translations" asksInList>
              <LanguagesBoard />
            </EditGate>
          }
          recitations={
            <EditGate concern="quran-recitations">
              <RecitationsBoard />
            </EditGate>
          }
        >
          {children}
        </QuranRecords>
      </ToolPanel>
    </TabMain>
  );
}
