"use client";

import type { ReactNode } from "react";
import { GateMark } from "../../_frame/ask-to-edit";
import { EditAccessProvider, useEditAccess } from "../../_frame/edit-access";
import type { Collection } from "./reads";

export const capital = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;

/** Whose a collection is, as it is said beside its name. */
export const keptBy = (c: Pick<Collection, "mine" | "keeper">) =>
  c.mine ? "yours" : c.keeper ? `kept by ${c.keeper}` : "kept by no one";

/**
 * Something in Studio that only some contributors may change: a file is its uploader's and its
 * collection's keeper's. Anyone else with Studio's grant reads it, and the trail says so.
 */
export function Yours({
  may,
  part,
  children,
}: {
  may: boolean;
  part: string;
  children: ReactNode;
}) {
  const editable = useEditAccess();
  // Without the grant, the gate around this one already asks for it.
  if (may || !editable) return children;
  return (
    <EditAccessProvider editable={false}>
      <GateMark concern="studio" part={part} readOnly />
      {children}
    </EditAccessProvider>
  );
}
