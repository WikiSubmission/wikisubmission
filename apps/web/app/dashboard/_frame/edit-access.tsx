"use client";

import { createContext, type ReactNode, useContext } from "react";

/*
 * Whether the viewer may edit what this part of the dashboard shows, set by `EditGate` from their
 * grants. The shared controls read it (EditableFact, LiveSwitch, SegmentedFact, DataText,
 * AddRecord, AddOrLink, RemoveRecord), so a contributor without the grant sees the same pages
 * read only, with no control that the database would refuse. Outside any gate it is true, as the
 * dashboard's own pages for developers and admins have always been.
 */
const EditAccess = createContext({ editable: true, depth: 0 });

/** A gate's access, one deeper than the gate around it, so the innermost speaks for the page. */
export function EditAccessProvider({
  editable,
  children,
}: {
  editable: boolean;
  children: ReactNode;
}) {
  const { depth } = useContext(EditAccess);
  return (
    <EditAccess.Provider value={{ editable, depth: depth + 1 }}>{children}</EditAccess.Provider>
  );
}

/**
 * This part's access, given to what it draws elsewhere: a mark in the trail renders in the panel's
 * head, outside the gate it was set under, and would otherwise read the default.
 */
export function CarryEditAccess({
  editable,
  depth,
  children,
}: {
  editable: boolean;
  depth: number;
  children: ReactNode;
}) {
  return <EditAccess.Provider value={{ editable, depth }}>{children}</EditAccess.Provider>;
}

/** Whether controls here may edit. */
export const useEditAccess = () => useContext(EditAccess).editable;

/** How many gates deep this part is (`EditGate`), for the trail to show the innermost. */
export const useGateDepth = () => useContext(EditAccess).depth;

/**
 * What only an editor sees: a control the shared ones do not cover (an upload, an Add of a tool's
 * own, a remove), drawn where the viewer may edit this part and nothing where they may only read.
 */
export function EditOnly({ children }: { children: ReactNode }) {
  return useEditAccess() ? children : null;
}
