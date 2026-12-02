"use client";

import { VStack } from "@ws/ui";
import { AiSources, AiText } from "../../../../components/reader-sheets/ai-text";
import type { AiAnswer } from "../../../../lib/ai";
import type { ReaderState } from "../../../../lib/reader/href";

/**
 * The account of a figure or a theme, its page's Overview, in full with its sources. It is
 * written ahead by the backend and kept (`quran_overviews`); the page shows what is kept and never
 * writes one itself.
 */
export function FigureAccount({ account, state }: { account: AiAnswer; state: ReaderState }) {
  return (
    <VStack>
      {/* In the lead's size, as the Daily deck's answers read. */}
      <AiText text={account.text} state={state} sources={account.sources} article font="lead" />
      <AiSources sources={account.sources} state={state} />
    </VStack>
  );
}
