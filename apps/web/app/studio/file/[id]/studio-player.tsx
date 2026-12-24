"use client";

import { useToast } from "@ws/ui";
import type { ReactNode } from "react";
import { RecordingProvider } from "../../../../components/recording";

/** What is heard on a file's page, the file or one verse of it: one at a time. */
export function StudioPlayer({ children }: { children: ReactNode }) {
  const { toast, show } = useToast();
  return (
    <RecordingProvider onFail={show}>
      {children}
      {toast}
    </RecordingProvider>
  );
}
