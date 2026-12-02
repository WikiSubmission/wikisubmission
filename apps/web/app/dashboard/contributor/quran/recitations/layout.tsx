import type { ReactNode } from "react";
import { EditGate } from "../../../_frame/edit-gate";

/** A recitation's sheet, editable by a grant of the recitations. */
export default function RecitationsLayout({ children }: { children: ReactNode }) {
  return <EditGate concern="quran-recitations">{children}</EditGate>;
}
