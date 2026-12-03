import { listedLibrary } from "@ws/db";
import type { ReactNode } from "react";
import { libraryShelvesKept } from "../../lib/library";
import { LibraryBar } from "./library-bar";

export const dynamic = "force-dynamic";

/** Every Library page under one bar: the sections as a choice, and the dock's search beneath. */
export default async function LibraryLayout({ children }: { children: ReactNode }) {
  const sections = listedLibrary(await libraryShelvesKept());
  return (
    <>
      <LibraryBar sections={sections.map((s) => ({ slug: s.slug, title: s.title }))} />
      {children}
    </>
  );
}
