"use client";

import { PageSheetActionLink, PageSheetActions, PageSheetProgress } from "@ws/reader";
import { ArrowOutGlyph, Shell, Text } from "@ws/ui";
import { useRef, useState } from "react";
import { browserQuran } from "../../lib/quran/browser";
import { useAsync } from "../../lib/use-async";
import { DocumentBody } from "../document-body";
import { DocumentVisit } from "../history/visits";
import { DocumentCover } from "../reader/cover-heads";
import { ScrollTo } from "../reader/scroll-to";
import { StudyFailed } from "./study-section";

/**
 * The introduction (0) or an appendix as a sheet over what is open, from a link in another sheet
 * (a source the chat cites) or a search result, which lands it on the block found. The text as
 * its page sets it, with the printed PDF in the bar; the run of documents stays on the page
 * itself. Read in the browser.
 */
export function DocumentStudy({ number, block }: { number: number; block?: number | undefined }) {
  const key = number === 0 ? "introduction" : `appendix-${number}`;
  const ref = useRef<HTMLDivElement>(null);
  const place = number === 0 ? undefined : `Appendix ${number}`;
  // A failed read is forgotten by the cache; asking again under a new key reads afresh. A
  // document that is not there (`document:39`) is an answer, not a failure.
  const [attempt, setAttempt] = useState(0);
  const read = useAsync(`document:${key}:${attempt}`, () => browserQuran().document(key));

  if (read.state === "failed")
    return (
      <Shell width="narrow">
        <StudyFailed what="document" onRetry={() => setAttempt((n) => n + 1)} />
      </Shell>
    );
  if (read.state !== "done") return <PageSheetProgress />;
  if (!read.value)
    return (
      <Shell width="narrow">
        <Text>There is no {place ?? "introduction"}.</Text>
      </Shell>
    );

  const doc = read.value;
  return (
    <div dir="ltr" ref={ref}>
      {block !== undefined ? <ScrollTo target={`block-${block}`} within={ref} /> : null}
      <PageSheetActions>
        <PageSheetActionLink href={doc.pdf} target="_blank" rel="noreferrer">
          <ArrowOutGlyph />
          PDF
        </PageSheetActionLink>
      </PageSheetActions>
      <DocumentVisit number={number} within={ref} />
      <DocumentCover docKey={key} title={doc.title} place={place} blocks={doc.blocks} as="h2" />
      <Shell width="reading" className="pt-md">
        <DocumentBody blocks={doc.blocks} />
      </Shell>
    </div>
  );
}
