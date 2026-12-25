"use client";

import { Button, CheckGlyph, MailGlyph } from "@ws/ui";
import { termNature } from "../../lib/studio";
import { TermsDialog } from "./terms-dialog";

/**
 * A work's terms as one mark, the same under a collection's title and among a file's facts: the
 * terms whole ("Free to use with credit"), a permission in the success ink, which opens the
 * guidance on acting on them. Never cut into a mark a clause: Free to use beside Credit required
 * read as two answers. Terms of a work's own are words to press.
 */
export function TermsMark({ terms, credit }: { terms: string; credit: string }) {
  const nature = termNature(terms);
  if (!nature) return <TermsDialog terms={terms} credit={credit} />;
  const Glyph = nature === "free" ? CheckGlyph : MailGlyph;
  return (
    <TermsDialog
      terms={terms}
      credit={credit}
      trigger={(open) => (
        <Button size="small" variant="glass" positive={nature === "free"} onClick={open}>
          <Glyph aria-hidden className="size-icon-sm" />
          {terms}
        </Button>
      )}
    />
  );
}
