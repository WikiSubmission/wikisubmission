import type { ReactNode } from "react";
import { EditGate } from "../../../_frame/edit-gate";

/** A position's sheet, editable by a grant of the Library's positions. */
export default function PositionsLayout({ children }: { children: ReactNode }) {
  return <EditGate concern="library-positions">{children}</EditGate>;
}
