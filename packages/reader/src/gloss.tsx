"use client";

import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { glossTerms } from "./gloss-terms.ts";
import { MarkedText } from "./marked.tsx";

/*
 * A word's gloss marked in its verse's English while the word's glance is open: the word row
 * reports the gloss of the word it shows (`useGlanceReport`), and the verse's text marks it
 * (`GlossText`). Each verse with words holds its own (`GlossScope`), so a glance marks its own
 * verse and no other.
 */

const Glanced = createContext<string | null>(null);
const Report = createContext<((gloss: string | null) => void) | null>(null);

/** The scope of one verse's words and its text. */
export function GlossScope({ children }: { children: ReactNode }) {
  const [glanced, setGlanced] = useState<string | null>(null);
  return (
    <Report.Provider value={setGlanced}>
      <Glanced.Provider value={glanced}>{children}</Glanced.Provider>
    </Report.Provider>
  );
}

/** Where a word row tells its verse which word's glance is open; nothing outside a scope. */
export const useGlanceReport = () => useContext(Report);

/** The verse's text with its marks, and the glanced word's gloss marked with any words handed in. */
export function GlossText({
  text,
  highlight,
  footnoteMark,
}: {
  text: string;
  highlight?: readonly string[] | undefined;
  footnoteMark?: string | undefined;
}) {
  const glanced = useContext(Glanced);
  const words = useMemo(() => [...(highlight ?? []), ...glossTerms(glanced)], [highlight, glanced]);
  return <MarkedText text={text} highlight={words} footnoteMark={footnoteMark} />;
}
