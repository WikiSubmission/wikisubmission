"use client";

import { useEffect } from "react";
import { setLibrarySection } from "../../lib/library/place";

/** Tells the Library's bar which section this work belongs to, so the bar keeps it chosen. */
export function WorkPlace({ section }: { section: string }) {
  useEffect(() => setLibrarySection(section), [section]);
  return null;
}
