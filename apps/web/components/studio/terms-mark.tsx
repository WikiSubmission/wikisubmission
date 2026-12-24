"use client";

import { Button } from "@ws/ui";
import type { ReactNode } from "react";
import { TermsDialog } from "./terms-dialog";

/** A collection's terms as a mark under its title, which opens the guidance on acting on them. */
export function TermsMark({
  terms,
  credit,
  positive,
  children,
}: {
  terms: string;
  credit: string;
  positive: boolean;
  children: ReactNode;
}) {
  return (
    <TermsDialog
      terms={terms}
      credit={credit}
      trigger={(open) => (
        <Button size="small" variant="glass" positive={positive} onClick={open}>
          {children}
        </Button>
      )}
    />
  );
}
