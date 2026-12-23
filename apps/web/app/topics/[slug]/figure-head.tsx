"use client";

import { VStack } from "@ws/ui";
import { AiSources, AiText } from "../../../components/reader-sheets/ai-text";
import type { AiAnswer } from "../../../lib/ai";
import type { CardVerse } from "../../../lib/quran";
import type { ReaderState } from "../../../lib/reader/href";

/**
 * A topic's account, its page's Overview, in full with its sources. It is written ahead by the
 * backend and kept (`quran_overviews`); the page shows what is kept and never writes one itself.
 * A verse the account cites on a line of its own stands there as its card, as in a chat's
 * answer, so the verses are read where the account speaks of them. The page reads those verses
 * as it is built (`verses`), so a card is sent with its words rather than filling in after.
 */
export function FigureAccount({
  account,
  state,
  verses,
}: {
  account: AiAnswer;
  state: ReaderState;
  verses: Readonly<Record<string, CardVerse>>;
}) {
  return (
    <VStack>
      {/* In the lead's size, as the Daily deck's answers read. */}
      <AiText
        text={account.text}
        state={state}
        sources={account.sources}
        cards="whole"
        verses={verses}
      />
      <AiSources sources={account.sources} state={state} />
    </VStack>
  );
}
