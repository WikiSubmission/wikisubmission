"use client";

import type { Scope } from "@ws/db/contract";
import { EVERYTHING_SCOPE } from "@ws/db/contract";
import { createContext, type ReactNode, useContext } from "react";

const ScopesContext = createContext<ReadonlyArray<Scope>>([EVERYTHING_SCOPE]);

/** The scopes (Everything, then the Library's sections) for every client component beneath. */
export function ScopesProvider({
  scopes,
  children,
}: {
  scopes: ReadonlyArray<Scope>;
  children: ReactNode;
}) {
  return <ScopesContext.Provider value={scopes}>{children}</ScopesContext.Provider>;
}

/** The scopes as the root layout read them from the Library. */
export const useScopes = () => useContext(ScopesContext);
