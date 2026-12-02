import type { ReactNode } from "react";
import { EditGate } from "../../../_frame/edit-gate";

/** One language's translation, editable by a grant of that language (or of every one). */
export default async function LanguageLayout({
  params,
  children,
}: {
  params: Promise<{ language: string }>;
  children: ReactNode;
}) {
  return (
    <EditGate concern="quran-translations" scope={(await params).language}>
      {children}
    </EditGate>
  );
}
